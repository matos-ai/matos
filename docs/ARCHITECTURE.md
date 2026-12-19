# Architecture Matos

Statut : **MVP en place** (jalon 1 fonctionnel de bout en bout). Les conventions de code sont dans `docs/CONVENTIONS.md` (décisions `D<n>`), les choix d'architecture en fin de document (décisions `A<n>`), et les manques côté FerrisKey dans `docs/ferriskey-needs.md`.

## 1. Workspace

Aligné sur mestier (un crate `core` hexagonal). Les adapters lourds sont isolés dans des crates dédiés (D2). Les noms de package sont préfixés `matos-` (D6).

```
apps/
  api/                 axum : API REST de la console, OpenAPI, WebSocket temps réel, lecture des coûts
  worker/              relais outbox → Iggy, orchestrateur des runs, indexeur des cartes (LanceDB)
  mcp-kanban/          rmcp : serveur MCP Kanban, seul outil des agents
  exporter/            événements de run (Iggy) → Parquet
  console/             React 19 + TanStack (même stack que mestier/webapp)
libs/
  args/                config clap partagée
  common/              ids newtypes, CoreError
  events/              enveloppe d'événement et catalogue (runs, cartes) ; ne dépend pas de core
  macros/              #[transactional], #[repository]
  telemetry/           init OTel (spans), propagation traceparent, signal d'arrêt
  auth/                vérification JWT FerrisKey multi-realm, token exchange RFC 8693
  core/
    domain/            organization, transcript, run (+ étapes), card, agent, similarity, authorization, event
    application/       MatosUseCase (méthodes #[transactional]) et MeetingPipeline
    infrastructure/    postgres (repositories, outbox, relais), autorisation locale auditée, coffre de délégations
  handlers/            AppState, ApiError, middleware d'authentification
  handlers-identity/   GET /api/v1/me
  handlers-runs/       transcripts, runs, timeline
  handlers-cards/      Kanban et validation humaine
  handlers-realtime/   WebSocket /api/v1/realtime
  handlers-analytics/  coûts et agents
  bus-iggy/            adapter EventBus (Iggy)
  runtime-rig/         adapter AgentRuntime et Embedder ; seul crate qui dépend de Rig
  vector-lancedb/      adapter VectorStore (LanceDB)
  analytics/           écriture Parquet et requêtes DataFusion
migrations/            sqlx, réversibles
deploy/                Terraform FerrisKey, init Postgres, chart Helm
```

Dépendances : `apps → handlers-* → core ← {bus-iggy, runtime-rig, vector-lancedb, auth}`. Les ports vivent dans `core/domain` ; les adapters les implémentent ; seuls les binaires connaissent les types concrets (alias de type, comme `MestierAuthorizer` dans mestier). Le port `Analytics` vit dans `libs/analytics` : c'est un côté lecture qui n'écrit aucune donnée métier.

## 2. Domaine

| Entité | Champs clés | Notes |
|---|---|---|
| `Transcript` | `id`, `org_id`, `submitted_by`, `title`, `body`, `created_at` | Texte brut, immuable. |
| `Run` | `id`, `org_id`, `transcript_id`, `initiated_by`, `status`, `pipeline`, `created_at`, `finished_at` | Machine à états persistée. |
| `Step` | `id`, `run_id`, `agent_id`, `seq`, `attempt`, `status`, `input`, `output`, `tokens_in`, `tokens_out`, `cost_micros`, `latency_ms`, `trace_id` | Une exécution d'agent. Une ligne par `(run_id, seq)` : un nouvel essai réécrit la ligne. |
| `Agent` | `id`, `org_id`, `kind`, `client_id` (FerrisKey), `model`, `prompt_version` | Un client FerrisKey par agent. |
| `Card` | `id`, `org_id`, `title`, `description`, `column`, `version`, `provenance`, `created_by_run` | `provenance = { transcript_id, start, end, quote }` : le passage exact. |

### Machine à états du `Run`

```mermaid
stateDiagram-v2
  [*] --> Queued
  Queued --> Running: worker prend le run
  Running --> Running: step terminé, step suivant
  Running --> Succeeded: dernier step OK
  Running --> Failed: step en échec après N tentatives
  Queued --> Cancelled
  Running --> Cancelled
  Succeeded --> [*]
  Failed --> [*]
  Cancelled --> [*]
```

Pipeline MVP : `Extract → Deduplicate → Write`. Chaque transition est une méthode du domaine (`Run::start`, `Run::complete_step`, ...) qui refuse les transitions invalides et produit un événement.

Colonnes Kanban : `Proposed → Todo → InProgress → Done`, plus `Rejected`. Seul un humain fait sortir une carte de `Proposed`. Cette règle est vérifiée par le PDP, pas seulement par l'UI.

## 3. Ports et adapters

| Port (`core/domain`) | Adapter MVP | Crate |
|---|---|---|
| `AgentRuntime` | Rig + rig-rmcp. Aucun type Rig dans la signature du port. | `runtime-rig` |
| `LlmEndpoint` | HTTP OpenAI-compatible (vLLM en prod, Ollama en dev) | `llm` |
| `EventBus` | Iggy | `bus-iggy` |
| `VectorStore` | LanceDB | `vector-lancedb` |
| `RunRepository`, `StepRepository`, `TranscriptRepository`, `CardRepository` | Postgres, sqlx `query!` | `core/infrastructure/postgres` |
| `Authorizer` | PDP AuthZEN FerrisKey (`POST /realms/{realm}/authzen/access/v1/evaluation`, voir A9) | `authz` |
| `Analytics` | DataFusion sur des fichiers Parquet | `analytics` |

## 4. Flux : transcript → run → cartes

```mermaid
sequenceDiagram
  autonumber
  actor U as Utilisateur
  participant C as Console
  participant API as apps/api
  participant PG as Postgres
  participant IG as Iggy
  participant W as apps/worker
  participant LLM as LlmEndpoint
  participant V as LanceDB
  participant MCP as apps/mcp-kanban
  participant PDP as FerrisKey PDP

  U->>C: dépose le transcript
  C->>API: POST /api/v1/transcripts (Bearer user)
  API->>PDP: evaluate(user, transcript.create, org)
  API->>PG: tx: Transcript + Run(Queued) + outbox(RunQueued)
  API-->>C: 202 { run_id }
  PG-->>IG: relais outbox → topic runs (A1)
  IG->>W: RunQueued
  W->>PG: Run → Running, Step 1 (Extract)
  W->>LLM: Extracteur : transcript → actions JSON typées
  W->>IG: StepCompleted
  W->>LLM: embeddings des actions
  W->>V: Dédoublonneur : plus proches cartes existantes
  W->>IG: StepCompleted
  W->>MCP: Rédacteur : create_card / update_card (jeton délégué)
  MCP->>PDP: evaluate(agent act-for user, card.create, org)
  MCP->>PG: tx: Card(Proposed) + outbox(CardProposed) + audit
  W->>PG: Run → Succeeded
  IG-->>API: CardProposed, StepCompleted
  API-->>C: WebSocket : nouvelle carte, timeline
```

Outbox (A1, en place) : `with_tx_emitting` écrit les événements émis dans `outbox_events` **dans la transaction métier**, puis `pg_notify('outbox_events')`, livré au commit seulement. Le relais (`OutboxRelay`, dans `apps/worker`) se réveille sur la notification, ou toutes les 2 s en secours. Il verrouille un lot (`FOR UPDATE SKIP LOCKED`), le publie dans Iggy puis marque `published_at`. Si le process meurt entre la publication et le marquage, le lot est republié : la livraison est *at least once*, et les consommateurs dédupliquent sur `EventEnvelope.id` (aussi utilisé comme id de message Iggy). Topologie Iggy : stream `matos`, un topic par `Topic` (`runs`), 3 partitions, clé de partition = `run_id`, ce qui garde l'ordre des événements d'un même run.

Autorisation (en place) : le port `Authorizer` est de forme AuthZEN (sujet, action, ressource, acteur). `evaluate_all` vérifie plusieurs écritures en une fois. Le seul moteur de production est `AuthzenAuthorizer` (enum `PolicyEngine`), qui interroge le PDP AuthZEN du realm de l'organisation (`{issuer}/authzen/access/v1/evaluation`, ou `evaluations` pour un lot), authentifié par un jeton `client_credentials` du client `matos-api` (rôle `matos-pdp`, jeton gardé jusqu'à son expiration). Un PDP injoignable ou une réponse invalide donnent un refus `pdp_unavailable`, sans moteur de repli et sans cache de décisions. `AuditedAuthorizer` enregistre chaque décision, refus compris. Le schéma et les politiques Cedar vivent dans `deploy/ferriskey/authz/` ; `deploy/ferriskey/authz/push.sh` les pousse dans le realm de façon idempotente (étiquette `managed_by=matos`, seules les politiques ainsi étiquetées sont créées, mises à jour ou supprimées), appelé par `scripts/bootstrap-ferriskey.sh`. Les variantes `DenyAll` (le proxy de sortie, qui ne décide rien) et `Cedar` (`CedarPolicyEngine`, feature `test-policies`, évalue ces mêmes politiques en processus pour les tests) ne servent pas en production ; `libs/core/tests/fixtures/authz_parity.jsonl` fige les décisions attendues. Il est vérifié avant chaque écriture et chaque lecture dans les services de domaine.

Durabilité : Postgres est la source de vérité de l'état du `Run`. Iggy transporte chaque transition. Au redémarrage, le worker relit les runs `Running` et reprend au premier step non terminé. Rejouer un run revient à relire son topic depuis l'offset 0 ; les steps sont idempotents par `(run_id, seq)` (contrainte `UNIQUE`, écriture en `ON CONFLICT DO UPDATE`).

Agents d'itération : ils consomment `CardEvent` (`CardApproved`, `CardRefineRequested`) et créent un `Run` dont le pipeline ne contient qu'un step. Le mécanisme est le même.

## 5. Flux d'identité

Vérifié de bout en bout contre FerrisKey `sha-ab8a2b8` (le 2026-10-16).

```mermaid
sequenceDiagram
  autonumber
  actor U as Utilisateur
  participant C as Console (client public)
  participant FK as FerrisKey (realm de l'org)
  participant API as apps/api (matos-api)
  participant W as worker (matos-agent-writer)
  participant MCP as mcp-kanban (matos-mcp)
  participant PDP as Authorizer (local, audité)

  U->>C: login
  C->>FK: Authorization Code + PKCE, resource=http://localhost:4100 (RFC 8707)
  FK-->>C: token { sub: U, azp: console, aud: [http://localhost:4100] }
  C->>API: requêtes Bearer
  Note over API: issuer connu (organizations) puis signature, exp, aud = AUTH_AUDIENCE, azp accepté
  API->>FK: token exchange (impersonation) subject = token U, audience = matos-agent-writer
  Note over API,FK: matos-api possède la ressource http://localhost:4100, donc il est partie au token de U
  FK-->>API: token { sub: U, azp: api, aud: [agent-writer] }, même exp
  W->>FK: client_credentials → actor_token { sub: compte de service, azp: agent-writer }
  W->>FK: token exchange (délégation) subject = token précédent, actor = actor_token, audience = matos-mcp
  FK-->>W: token { sub: U, azp: agent-writer, aud: [matos-mcp], act: { client_id: agent-writer } }, même exp
  W->>MCP: tools/call create_card (Bearer délégué)
  MCP->>MCP: issuer connu, signature, aud = matos-mcp, act présent (sinon 403 delegation_required)
  MCP->>PDP: evaluate(subject = U, actor = agent-writer, card.create, run_id)
  PDP-->>MCP: allow / deny, écrit dans authorization_decisions
```

- Un realm FerrisKey par organisation. L'API accepte plusieurs issuers, connus via la table `organizations`.
- Vérification d'un token (`libs/auth`), dans cet ordre :
  1. lecture de `iss` sans vérification ;
  2. l'issuer doit appartenir à une organisation, sinon 401 (aucune clé n'est jamais récupérée chez un issuer inconnu) ;
  3. JWKS obtenu via la découverte OIDC, en cache par issuer, re-fetch au plus une fois par 30 s sur `kid` inconnu ;
  4. signature RS256, `iss`, `exp` (30 s de tolérance), `typ = Bearer`, `aud` (API : `AUTH_AUDIENCE` ; MCP : `matos-mcp`) ;
  5. `azp` dans la liste des clients acceptés ; pour un token délégué, c'est le `client_id` de l'acteur courant (`act`) qui compte.
- La console utilise le flux Authorization Code + PKCE, avec `redirect_uri = /callback` et `resource` (RFC 8707). La route `/callback` est hors du layout authentifié : elle traite le `code`, puis renvoie vers la page demandée au départ (`returnTo`, chemin local uniquement).
- Provisioning : `deploy/ferriskey/terraform` (realm, clients) et `scripts/bootstrap-ferriskey.sh` (`allowed_resources`, propriétaire de la ressource API, `token_exchange_enabled`, policies `api → agent` en impersonation et `agent → matos-mcp` en délégation).
- Chaque jeton de la chaîne garde l'`exp` du jeton de l'utilisateur (30 min sur la stack locale) : voir A2 et `docs/ferriskey-needs.md`, besoin 2.
- Le MCP Kanban est une ressource protégée : métadonnées RFC 9728 (`/.well-known/oauth-protected-resource`), challenge `WWW-Authenticate: Bearer resource_metadata=…`, comme `mestier/apps/mcp-gateway`. Il est sans état : chaque requête porte son jeton.
- Règles des agents (politiques Cedar de `deploy/ferriskey/authz/`) :
  - ils proposent, lisent et commentent ;
  - ils modifient une carte tant qu'elle n'est ni terminée ni rejetée ;
  - ils ne sortent jamais une carte de « Proposé », et ne déplacent jamais une carte vers « Proposé » ou « Rejeté » ;
  - une carte proposée par un agent cite obligatoirement le passage exact du transcript (vérifié caractère par caractère).

## 5 bis. Exécution d'un run (`MeetingPipeline`, `apps/worker`)

- Iggy réveille l'orchestrateur, Postgres décide : un run ne s'exécute qu'une fois réclamé en base (`FOR UPDATE SKIP LOCKED`, `heartbeat_at`). Un balayage toutes les 30 s rattrape les événements perdus et les runs abandonnés : un run `running` sans heartbeat depuis 15 min est repris par un autre worker.
- Chaque étape est enregistrée dans `run_steps` et validée en base avant la suivante ; aucun appel au modèle ne se fait dans une transaction. Un run repris saute les étapes déjà réussies et réutilise la sortie stockée de l'extraction.
- Extract : le modèle renvoie des actions typées et des citations ; `locate` les retrouve dans le transcript (espaces, casse et apostrophes tolérés), et la citation stockée est toujours le texte exact du transcript. Une action introuvable est écartée et comptée.
- Deduplicate (`deduplicator`) : chaque action est comparée aux cartes de l'organisation indexées dans LanceDB (embeddings `bge-m3` via le même endpoint, cartes rejetées exclues). Score ≥ 0,75 : doublon ; < 0,65 : nouvelle carte ; entre les deux, le modèle juge « même tâche ? » et sa raison est gardée dans la sortie de l'étape. Un doublon ne crée pas de carte : le code commente la carte existante (« Mentionné à nouveau… »). Le worker indexe chaque carte créée ou modifiée (consommateur `card-indexer` sur le topic `cards`). Limite connue : une reformulation lointaine (score < 0,65, par ex. « Mettre en ligne les nouveaux tarifs » / « Mettre à jour la page de prix », 0,61) n'est pas reconnue.
- Write : l'agent Rédacteur n'a qu'un outil, `propose_card(action_index, title, description)`. La provenance, le `run_id` et le jeton viennent du code, jamais du modèle, et une action ne donne qu'une carte.
- Réessais : 3 tentatives avec backoff pour les erreurs transitoires (modèle ou FerrisKey injoignable) ; un refus ou une sortie invalide échoue tout de suite, avec la raison stockée sur le run.
- Coût : tokens × prix par million (`LLM_PRICE_*`, 0 pour Ollama), par étape. L'exporteur (`apps/exporter`) écrit les événements de run en Parquet ; l'API les interroge avec DataFusion (`/api/v1/analytics/costs`, `/api/v1/agents`).
- Rapports de coût sur une période : `GET /api/v1/analytics/costs/{projects,agents,tasks,users,days}` (`days` : dépense par jour UTC) (`libs/handlers-audit`, autorisation `Action::AuditRead`). Ils lisent Postgres (`run_steps`, jointures runs, cartes, projets), sur `[from, to[` (30 jours par défaut), filtrables par `agent_id` et `card_id` (404 si l'id n'est pas de l'organisation). `/api/v1/analytics/costs` continue de lire le Parquet.
- Timeline : `GET /api/v1/runs/{id}/timeline` (étapes, appels d'outils, décisions du PDP, totaux) ; page `/runs/$runId` dans la console, avec un lien vers la trace Jaeger.

## 6. Observabilité

- `telemetry` exporte les **spans** en OTLP/gRPC quand `OTLP_ENDPOINT` est défini ; les logs restent sur stderr. Jaeger (A6) n'accepte que des traces. Métriques et logs OTLP arriveront avec un collecteur, si le besoin apparaît : les coûts viennent de DataFusion, pas de métriques OTel.
- Une seule trace par run, de l'API au MCP en passant par le worker : le `traceparent` voyage dans l'enveloppe Iggy, puis dans l'en-tête HTTP des appels MCP (vérifié : 45 spans sur 3 services pour un run réel).
- Spans selon les conventions GenAI : `gen_ai.operation.name`, `gen_ai.request.model`, `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`, `gen_ai.tool.name`. Le `trace_id` voyage dans l'enveloppe Iggy, si bien qu'un run forme une seule trace de l'API au MCP.
- La console lit :
  - **runs en cours, timeline, agents actifs** depuis Postgres (`runs`, `steps`, `pdp_decisions`), en direct via WebSocket ;
  - **coûts par run, agent et utilisateur** depuis `analytics` (DataFusion sur Parquet). Le coût = tokens × prix par modèle, défini en config.
  - **coûts par projet, agent, tâche et utilisateur** sur une période depuis Postgres (`run_steps` joint aux runs, cartes et projets), pas depuis le Parquet.
- Dev local : collecteur OTel + un backend de traces (A6).

## 7. Dev local

`docker-compose.yml` : `postgres:17`, `apache/iggy:0.9.0`, FerrisKey (API + migrations + console, figés sur un build de `main`), `ollama`, `jaeger`. Ports dans la plage 4000–4199 pour ne pas entrer en conflit avec mestier et FerrisKey en local (voir `README.md`).

`scripts/bootstrap-ferriskey.sh` (Terraform + API admin) crée le realm de démo, les clients `matos-console`, `matos-api`, `matos-mcp`, un client par agent, la ressource API et les policies d'échange.

Iggy 0.9 sous Docker Desktop : `IGGY_SHARDING_CPU_ALLOCATION=1`, sinon le serveur échoue à fixer la mémoire des shards sur un nœud NUMA.

## 8. Décisions d'architecture

Ces choix ne sont couverts par aucun des repos de référence. Chacun a été présenté avec deux options ; la recommandation a été retenue, sauf mention contraire dans la colonne de droite.

| # | Décision | Option 1 | Option 2 | Reco |
|---|---|---|---|---|
| A1 | Postgres → Iggy | **Outbox** : événement écrit dans la transaction, un relais publie dans Iggy | Publication directe dans Iggy après le commit | 1 : reprend la règle mestier « un événement existe si et seulement si sa transaction a commité ». Aucun événement n'est perdu si le process meurt entre le commit et la publication. |
| A2 | Jeton délégué pour un run asynchrone | **En place (option chiffrée, choix du 2026-10-16)** : au dépôt, l'API échange le jeton de l'utilisateur contre un jeton adressé à l'agent, le chiffre en AES-256-GCM (`DELEGATION_KEY`, données associées `run_id/agent`) dans `run_delegations`, dans la même transaction que le run ; le worker le déchiffre, l'agent l'échange contre un jeton délégué pour le MCP ; la ligne est détruite à la fin du run. | — | Provisoire jusqu'au grant de délégation FerrisKey (`docs/ferriskey-needs.md`, besoin 2). Limite connue : chaque jeton reste borné par la session de l'utilisateur (besoin 5). |
| A3 | Hébergement du MCP Kanban | **Binaire séparé** `apps/mcp-kanban` | Routes montées dans `apps/api` | 1 : audience distincte et surface réduite, comme `mestier/apps/mcp-server`. |
| A4 | Embeddings pour LanceDB | **Même endpoint OpenAI-compatible** (`/v1/embeddings`) | Modèle local in-process (`fastembed`) | 1 : aucune nouvelle dépendance, un seul endpoint à opérer. |
| A5 | Stockage Parquet | **S3-compatible** (RustFS en dev, comme les deux repos) | Volume local | 1 : déjà présent dans la stack Ferrislabs, et adapté à Kubernetes. |
| A6 | Backend de traces en dev | **SigNoz** (comme mestier) | Jaeger seul | 2 pour le MVP : un seul conteneur, et la console Matos affiche elle-même coûts et timeline. |
| A7 | Provisioning des clients agents | **Seed déclaratif** (script au démarrage du compose) | Provisioning par l'API admin FerrisKey à la création de l'org | 1 pour le MVP, 2 plus tard. |
| A8 | LLM en dev | **Ollama** (API OpenAI-compatible) | vLLM en CPU | 1 : plus simple sur un poste de dev. |
| A9 | PDP AuthZEN FerrisKey : le endpoint HTTP est seulement spécifié (`docs/design/authz/07-http-authzen.md`), et ni `main` ni `origin/main` ne l'exposent. | Attendre le endpoint FerrisKey | Adapter `AuthzenAuthorizer` derrière le même port (un moteur local temporaire a existé, supprimé depuis) | 2. Besoin transmis dans `docs/ferriskey-needs.md` Besoin 1. |
| A10 | Client MCP de l'agent Rédacteur | **Outils Rig maison** appelant le serveur avec le client `rmcp` 3.5.1 | `rig-rmcp` (tire `rmcp` 2.x) | 1 : une seule version de `rmcp` dans le workspace. |
| A11 | Doublons dans la zone grise de similarité (0,65–0,75) | **Juge LLM** « même tâche ? », raison conservée | Seuil abaissé à 0,70 + embeddings symétriques | 1 : un doublon visible vaut mieux qu'une tâche perdue ; le juge tranche ce que le score ne sépare pas. |

A5 en pratique : le jeu Parquet est sur un volume local (dev, et PVC dans le chart) ; une URI `s3://` est refusée explicitement tant que l'accès S3 n'est pas branché.
