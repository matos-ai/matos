# Chantier : gouvernance et routage des modèles

Statut : en cours, ouvert le 2026-12-19. Taille L, découpé en cinq PR indépendantes.

Ce fichier est l'artefact d'état du chantier : décisions, découpage, état de chaque PR, contrats figés. Chaque PR y ajoute sa section détaillée avant son code.

## Origine

Comparaison de Matos avec deux harnais d'agents, NOTREcode et T3 Code. Cinq mécanismes sont repris, adaptés au multi-tenant et à Kubernetes :

1. reçus de commande (T3 Code `CommandReceiptStore`) ;
2. plusieurs clés par fournisseur avec bascule (NOTREcode `ai-accounts`, `models`) ;
3. budget vérifié avant chaque appel au modèle (NOTREcode `budgets`) ;
4. pré-approbations bornées, expiration, plafond d'autonomie (T3 `RuntimeRequest`, NOTREcode `approvals`) ;
5. instantané git par étape de l'Exécutant (T3 `CheckpointCaptureService`).

## Décisions

| # | Décision | Retenue | Écartée |
|---|---|---|---|
| G1 | Niveau des clés multiples | Organisation **et** membre : chaque personne enregistre plusieurs clés par fournisseur | Organisation seule |
| G2 | Bascule de clé dans le proxy de l'Exécutant | Dès la PR 2 | Worker seul en v1 |
| G3 | Stratégies de sélection | `priority` et `round-robin` | `most-remaining`, `sticky` : les clés d'API exposent mal leur quota |
| G4 | Budget de l'Exécutant | Le rôle `matos_egress_proxy` reçoit `INSERT`/`UPDATE` sur la seule table `budget_reservations` | Contrôle entre deux étapes seulement |
| G5 | Budget atteint | Nouveau statut de run `Paused`, relancé par une dérogation d'admin | Échec du run |
| G6 | Instantanés de l'Exécutant | Après chaque outil d'écriture (hook Claude Code, événements de tour Codex), sortis par un marqueur du flux | Abandon |
| G7 | Avis d'un second modèle sur les approbations | Reporté | Inclus, désactivé |
| G8 | Expiration d'une approbation en attente | 7 jours par défaut | 24 h, aucune |
| G9 | Reçus de commande : où les écrire | Middleware HTTP après l'authentification, réservation de la clé avant le handler, réponse enregistrée après | Dans la transaction de chaque use case : exact, mais demande de passer la clé à chaque use case |

G9 a une conséquence : si le processus meurt entre l'effet et l'enregistrement de la réponse, le reçu reste « en cours ». Un rejeu reçoit alors 409, jamais un second effet. L'invariant qui compte (pas de double effet) tient.

## Découpage

Une PR par ligne, chacune partant de `main`. Les PR passent l'une après l'autre dans le même checkout.

| PR | Branche | Mission | Dépend de | État |
|---|---|---|---|---|
| 0 | `fix/approval-owner-and-offsets` | Offsets Iggy validés après traitement, doc de la clé de `run_steps` | — | PR #79 |
| 1 | `feat/command-receipts` | `Idempotency-Key` sur les requêtes qui modifient | — | implémentée |
| 2 | `feat/provider-key-failover` | Plusieurs clés par fournisseur, sélection, bascule, clé enregistrée par étape | — | à spécifier |
| 3 | `feat/per-call-budget` | Estimation et réservation avant chaque appel, alerte, pause, dérogation | PR 2 (handlers du proxy) | à spécifier |
| 4 | `feat/approval-envelopes` | Pré-approbations bornées, expiration, plafond d'autonomie Cedar | — | à spécifier |
| 5 | `feat/executor-checkpoints` | Instantané git après chaque outil d'écriture, diff par étape | — | à spécifier |

Défaut connu repris par la PR 3 : un modèle sans prix connu coûte 0 (`libs/runtime-rig/src/integrator/mod.rs:191`), donc il échappe au budget.

Fausse alerte écartée : une approbation sans run est décidable par tout membre. C'est voulu (`ac12810`) : l'écriture s'exécute alors au nom de qui décide.

---

## PR 1 : reçus de commande

Goal
  Un client qui renvoie la même requête avec le même `Idempotency-Key` obtient la réponse de la première, sans second effet.

Context
  Aucune route ne déduplique aujourd'hui : un client qui réessaie après une coupure crée un second run, un second commentaire ou une seconde exécution. Les gardes existantes (`runs_one_active_execution`, `approvals_pending_tool_call`) ne couvrent que quelques cas. Le bénéficiaire principal est un client d'API : script, intégration, routine externe. La console n'envoie pas encore l'en-tête.

Glossary
  - Reçu (`CommandReceipt`) : trace d'une requête rangée sous une clé, avec l'empreinte de la requête et, une fois traitée, sa réponse.
  - Empreinte (`RequestFingerprint`) : SHA-256 de la méthode, du chemin avec sa query et du corps.

Invariants
  - Une même clé, dans une même portée, ne produit jamais deux effets. [test]
  - Une clé est propre à une portée `(organisation, sujet)` : la clé d'un membre n'interfère jamais avec celle d'un autre. [type : `ReceiptScope`, et test]
  - Une clé vaut 1 à 255 caractères ASCII visibles (0x21 à 0x7E). [type : `IdempotencyKey::try_from`]
  - Une réponse 5xx n'est jamais enregistrée : le reçu est libéré et le client peut réessayer. [test]
  - Sans en-tête, le comportement est inchangé. [test]
  - Un reçu de plus de 24 h ne compte plus. [test sur la fonction pure `decide`]

Out of scope
  - L'envoi de l'en-tête par la console.
  - Les webhooks `/hooks/*` : ils n'ont pas d'identité et ne passent pas par le middleware.
  - Les reçus dans la transaction du use case (voir G9).
  - La documentation de l'en-tête dans chaque opération OpenAPI.

Design
  Domain : `libs/core/src/domain/receipt/` ; `IdempotencyKey`, `RequestFingerprint`, `ReceiptScope`, `StoredResponse`, `ExistingReceipt`, `Claim` ; fonction pure `decide(existing, fingerprint, now) -> Decision`.
  Ports : `ReceiptRepository` dans `domain/receipt/ports.rs`, dispatch statique (type concret `PgReceiptRepository` à l'assemblage, comme les autres repositories).
  Adapters : `libs/core/src/infrastructure/receipt/postgres.rs`, `#[repository(domain = CommandReceipt, backend = Postgres)]`.
  Application : `libs/core/src/application/receipt.rs`, méthodes `#[transactional(receipt)]` sur `MatosUseCase` : `claim_receipt`, `complete_receipt`, `release_receipt`, `purge_receipts`.
  HTTP : `libs/handlers/src/idempotency.rs`, middleware `idempotency` posé par `route_layer` sur le routeur protégé, **à l'intérieur** de l'authentification (il lit l'extension `Caller`).
  Worker : purge horaire des reçus de plus de 24 h.
  Errors : `ApiError` existant ; codes `invalid_idempotency_key` (400), `idempotency_body_too_large` (413), `idempotency_in_progress` (409), `idempotency_key_reused` (422).

Comportement du middleware
  1. Méthode `GET`, `HEAD` ou `OPTIONS`, ou en-tête absent : la requête passe telle quelle.
  2. En-tête invalide : 400 `invalid_idempotency_key`.
  3. Corps lu en entier, plafonné à 1 Mio, sinon 413 `idempotency_body_too_large`.
  4. `claim` :
     - `Started` : le handler s'exécute. Statut ≥ 500 : `release`. Sinon `complete` avec le statut, le `Content-Type` et le corps (un corps de plus de 1 Mio est enregistré vide).
     - `Replay` : la réponse enregistrée est renvoyée, avec l'en-tête `Idempotent-Replayed: true`.
     - `InProgress` : 409 `idempotency_in_progress`.
     - `Reused` : 422 `idempotency_key_reused`.

Acceptance
  @spec-receipts-1  Deux `POST /api/v1/transcripts` avec la même clé et le même corps créent un seul run ; la seconde réponse a le même statut et le même corps, plus `Idempotent-Replayed: true`.
  @spec-receipts-2  Même clé, corps différent : 422 `idempotency_key_reused`, aucun effet.
  @spec-receipts-3  Sans en-tête, deux requêtes identiques créent deux effets.
  @spec-receipts-4  Une requête arrivée pendant que la première avec la même clé s'exécute reçoit 409 `idempotency_in_progress`.
  @spec-receipts-5  Un handler qui répond 500 libère le reçu : la même clé réexécute le handler.
  @spec-receipts-6  La même clé envoyée par deux membres différents donne deux effets.
  @spec-receipts-7  `decide` traite un reçu de plus de 24 h comme absent.
  @spec-receipts-8  Une clé vide, de plus de 255 caractères ou non ASCII reçoit 400 `invalid_idempotency_key`.
  @spec-receipts-9  `purge_receipts(before)` supprime les reçus créés avant `before`, et seulement eux.

Simulation
  Non : la concurrence se résume à une contrainte de clé primaire Postgres, couverte par @spec-receipts-4.

Frozen contracts
```rust
// libs/core/src/domain/receipt/mod.rs
pub const RECEIPT_TTL: chrono::TimeDelta = chrono::TimeDelta::hours(24);
pub const STORED_BODY_MAX_BYTES: usize = 1024 * 1024;

pub struct IdempotencyKey(String);                       // 1..=255, 0x21..=0x7E
impl TryFrom<&str> for IdempotencyKey { type Error = CoreError; }   // CoreError::Invalid
impl IdempotencyKey { pub fn as_str(&self) -> &str; }

pub struct RequestFingerprint([u8; 32]);
impl RequestFingerprint {
    pub fn of(method: &str, path_and_query: &str, body: &[u8]) -> Self;
    pub fn as_bytes(&self) -> &[u8; 32];
    pub fn from_bytes(bytes: [u8; 32]) -> Self;
}

pub struct ReceiptScope { pub organization_id: OrganizationId, pub subject: String }

pub struct StoredResponse { pub status: u16, pub content_type: Option<String>, pub body: Vec<u8> }

pub struct ExistingReceipt {
    pub fingerprint: RequestFingerprint,
    pub response: Option<StoredResponse>,
    pub created_at: DateTime<Utc>,
}

pub enum Decision { Start, Restart, Replay(StoredResponse), InProgress, Reused }
pub fn decide(existing: Option<ExistingReceipt>, fingerprint: &RequestFingerprint, now: DateTime<Utc>) -> Decision;

pub enum Claim { Started, Replay(StoredResponse), InProgress, Reused }

// libs/core/src/domain/receipt/ports.rs
#[cfg_attr(any(test, feature = "mock"), mockall::automock)]
pub trait ReceiptRepository: Send {
    fn claim(&mut self, scope: &ReceiptScope, key: &IdempotencyKey, fingerprint: &RequestFingerprint, now: DateTime<Utc>)
        -> impl Future<Output = Result<Claim, CoreError>> + Send;
    fn complete(&mut self, scope: &ReceiptScope, key: &IdempotencyKey, response: &StoredResponse, now: DateTime<Utc>)
        -> impl Future<Output = Result<(), CoreError>> + Send;
    fn release(&mut self, scope: &ReceiptScope, key: &IdempotencyKey)
        -> impl Future<Output = Result<(), CoreError>> + Send;
    fn purge(&mut self, before: DateTime<Utc>) -> impl Future<Output = Result<u64, CoreError>> + Send;
}
```

```sql
-- migrations/20261219000001_command_receipts.up.sql
CREATE TABLE command_receipts (
    organization_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
    subject TEXT NOT NULL,
    idempotency_key TEXT NOT NULL,
    fingerprint BYTEA NOT NULL,
    status SMALLINT,
    content_type TEXT,
    body BYTEA,
    created_at TIMESTAMPTZ NOT NULL,
    completed_at TIMESTAMPTZ,
    PRIMARY KEY (organization_id, subject, idempotency_key)
);
CREATE INDEX command_receipts_created_at ON command_receipts (created_at);
```

Risks / open questions
  - Le corps est lu en entier avant le handler, et seulement quand l'en-tête est présent. Un envoi de pièce jointe avec une clé est plafonné à 1 Mio (413). Responsable : PR 1, à revoir si un client en a besoin.
  - La table croît avec l'usage, bornée par la purge horaire.

Verify (exit)
```bash
cargo fmt --all --check
SQLX_OFFLINE=true cargo clippy --workspace --all-targets -- -D warnings
SQLX_OFFLINE=true cargo test --workspace --lib --bins
DATABASE_URL=postgres://matos:matos@localhost:5442/matos_test REQUIRE_DATABASE_URL=1 \
  SQLX_OFFLINE=true cargo test -p matos-core -p matos-handlers -p matos-handlers-runs --tests -- --test-threads=1
```

Amended: 2026-12-19, à l'implémentation.
  - Le marqueur de repository s'appelle `Receipt` : `#[transactional(receipt)]` dérive son nom du paramètre.
  - 400 et 413 passent par une variante `ApiError::Coded { status, code, message }` : `BadRequest` répond 422.
  - Un flux `text/event-stream` passe sans être mis en mémoire ; le reçu garde son statut et un corps vide.
  - Si la réponse ne peut pas être lue ou enregistrée après le handler, le reçu reste en cours : un rejeu reçoit 409, jamais un second effet.

---

## PR 2 : plusieurs clés par fournisseur, avec bascule

Goal
  Un membre ou un admin enregistre plusieurs clés par fournisseur ; un appel au modèle qui se heurte à une limite de débit, une surcharge ou une clé refusée repart aussitôt sur la clé suivante, et la clé utilisée est connue.

Context
  `provider_credentials` a pour clé primaire `(organization_id, kind)` et `user_provider_credentials` `(organization_id, subject, kind)` : une seule clé par fournisseur et par portée. Le worker réessaie une étape 3 fois sur la même clé (`retry_transient`, `libs/core/src/application/pipeline.rs:342`). Le proxy de sortie relaie la première réponse, 429 compris (`apps/egress-proxy/src/forward.rs:78`). `http_failure` range 429 et 529 dans `CoreError::Internal`, sans les distinguer (`libs/runtime-rig/src/anthropic.rs:262`).

Glossary
  - Clé (`ProviderKey`) : un secret d'un fournisseur dans une portée (organisation ou membre), avec un libellé, une priorité, un état actif et une pause éventuelle.
  - Pause (`cooldown_until`) : instant avant lequel une clé n'est plus choisie, après un refus du fournisseur.
  - Candidats : liste ordonnée des clés utilisables pour un appel.

Invariants
  - Les candidats d'un membre passent avant ceux de l'organisation, pour un même fournisseur. [test]
  - Une clé désactivée ou en pause n'est jamais candidate, sauf si toutes le sont : on essaie alors celle dont la pause finit le plus tôt. [test]
  - La bascule n'a lieu qu'avant toute sortie du modèle : le proxy ne bascule jamais une réponse déjà relayée. [test]
  - Une clé est tentée au plus une fois par tentative d'étape. [test]
  - Un secret n'apparaît jamais dans une réponse d'API, un log ou un span. [test, comme aujourd'hui]
  - `priority` est un entier de 0 à 100. [type : `KeyPriority::try_from`]

Out of scope
  - Une chaîne de modèles de repli par rôle.
  - Les stratégies `most-remaining` et `sticky` (G3).
  - L'enregistrement en base de la clé utilisée par l'Exécutant : le proxy n'écrit pas dans `run_steps`. Il la met dans un attribut de span.
  - Un nouveau chiffrement des clés existantes.

Design
  Domain : `libs/core/src/domain/provider/` gagne `ProviderKeyId`, `KeyPriority`, `KeyScope`, `RoutingStrategy`, `ProviderKey`, `KeySummary`, la fonction pure `candidates`. `ProviderAccess` porte l'identifiant de sa clé. `ModelTarget` porte les candidats de repli.
  Erreur : `CoreError` gagne `Unavailable { reason, retry_after }` ; HTTP 503. `retry_transient` le traite comme `Internal` une fois les candidats épuisés.
  Worker : la boucle d'une étape prend `target.access`, puis chaque `fallback`, tant que l'erreur est `Unavailable` ; elle met la clé en pause (`Retry-After`, sinon 60 s ; 401 ou 403 : 15 min) et enregistre la clé retenue et les clés écartées sur `run_steps`.
  Proxy : `Credentials::executor_keys` renvoie les candidats ; le handler renvoie le corps déjà lu à la clé suivante sur 401, 403, 429, 500, 502, 503, 504 ou 529, avant de relayer quoi que ce soit ; les pauses vivent en mémoire du proxy, qui lit aussi `cooldown_until` en base.
  Chiffrement : l'association des données reste `{org}/{kind}` et `user/{org}/{subject}/{kind}`. Échanger deux clés d'un même fournisseur dans une même portée n'apporte rien à un attaquant, et aucun secret existant n'a besoin d'être rechiffré.
  Préférences d'un membre : `default_model` et `is_default` décrivent un fournisseur, plus une clé. Ils partent dans `user_provider_preferences`.

API (remplace les routes par fournisseur ; la console est le seul client)
  | Méthode | Chemin | Action PDP |
  |---|---|---|
  | GET | `/api/v1/providers` (fournisseurs, clés sans secret, stratégie) | `provider.read` |
  | POST | `/api/v1/providers/{kind}/keys` | `provider.manage` |
  | PATCH | `/api/v1/providers/keys/{key_id}` (libellé, priorité, actif) | `provider.manage` |
  | DELETE | `/api/v1/providers/keys/{key_id}` | `provider.manage` |
  | POST | `/api/v1/providers/keys/{key_id}/test` | `provider.manage` |
  | PUT | `/api/v1/providers/{kind}/routing` | `provider.manage` |
  | GET, POST, PATCH, DELETE, POST test, PUT routing | les mêmes sous `/api/v1/me/providers…` | `user_provider.manage` |
  | PUT | `/api/v1/me/providers/{kind}/preferences` (`default_model`, `is_default`) | `user_provider.manage` |

Acceptance
  @spec-keys-1  Un admin ajoute deux clés Anthropic ; `GET /api/v1/providers` les montre avec leur aperçu, jamais le secret.
  @spec-keys-2  Un membre ajoute deux clés Anthropic sous `/api/v1/me/providers` ; un autre membre ne les voit pas.
  @spec-keys-3  `candidates` en `priority` : membre avant organisation, priorité croissante, clés désactivées et en pause exclues.
  @spec-keys-4  `candidates` en `round_robin` : à priorité égale, la clé utilisée le moins récemment passe en premier.
  @spec-keys-5  Toutes les clés en pause : `candidates` rend celle dont la pause finit le plus tôt.
  @spec-keys-6  Worker : le fournisseur répond 429 avec `Retry-After: 30` à la première clé et 200 à la seconde ; l'étape réussit, `run_steps` enregistre la seconde clé et `[{ key_id: première, reason: "rate_limited" }]`, la première est en pause 30 s.
  @spec-keys-7  Worker : toutes les clés répondent 529 ; l'étape échoue en transitoire, puis la reprise de `retry_transient` recommence la liste.
  @spec-keys-8  Proxy : 429 sur la première clé, 200 sur la seconde ; l'Exécutant reçoit 200 et le fournisseur a vu les deux clés, dans l'ordre.
  @spec-keys-9  Proxy : une réponse 200 déjà commencée n'est jamais rejouée ; un 400 n'entraîne aucune bascule.
  @spec-keys-10 Les clés existantes survivent à la migration : chacune devient une clé de priorité 0, active, et un run lancé après la migration l'utilise.
  @spec-keys-11 La console liste les clés par fournisseur, en ajoute, en désactive, en supprime, change leur priorité et la stratégie, côté organisation et côté membre.

Frozen contracts
```rust
// libs/common/src/lib.rs, nouvelle variante de CoreError
#[error("unavailable: {reason}")]
Unavailable { reason: UnavailableReason, retry_after: Option<std::time::Duration> },

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UnavailableReason { RateLimited, Overloaded, Unauthorized, Upstream }
// as_str: "rate_limited" | "overloaded" | "unauthorized" | "upstream" ; Display = as_str

// libs/common : id!(ProviderKeyId)

// libs/core/src/domain/provider/mod.rs
pub struct KeyPriority(u8);                                   // 0..=100
impl TryFrom<i64> for KeyPriority { type Error = CoreError; }
pub enum KeyScope { Organization, Member { subject: String } }
pub enum RoutingStrategy { Priority, RoundRobin }             // as_str: "priority" | "round_robin"
pub struct ProviderKey {
    pub id: ProviderKeyId,
    pub organization_id: OrganizationId,
    pub scope: KeyScope,
    pub kind: ProviderKind,
    pub label: String,
    pub secret: SecretToken,
    pub base_url: Option<String>,
    pub preview: String,
    pub priority: KeyPriority,
    pub enabled: bool,
    pub cooldown_until: Option<DateTime<Utc>>,
    pub last_used_at: Option<DateTime<Utc>>,
    pub created_by: String,
    pub updated_at: DateTime<Utc>,
}
pub struct KeySummary { /* ProviderKey sans secret */ }
pub struct ProviderAccess {                                   // champ ajouté
    pub key: Option<ProviderKeyId>,                           // None : endpoint par défaut du worker
    pub kind: ProviderKind,
    pub secret: SecretToken,
    pub base_url: Option<String>,
}
pub struct ModelTarget {                                      // champ ajouté
    pub model: ModelRef,
    pub access: Option<ProviderAccess>,
    pub fallbacks: Vec<ProviderAccess>,
}
pub struct SkippedKey { pub key: ProviderKeyId, pub reason: UnavailableReason }
pub fn candidates(
    member: Vec<ProviderKey>, member_strategy: RoutingStrategy,
    organization: Vec<ProviderKey>, organization_strategy: RoutingStrategy,
    now: DateTime<Utc>,
) -> Vec<ProviderAccess>;

// libs/core/src/domain/provider/ports.rs
pub trait ProviderKeyRepository: Send {
    fn list(&mut self, organization_id: OrganizationId, scope: &KeyScope, kind: Option<ProviderKind>)
        -> impl Future<Output = Result<Vec<ProviderKey>, CoreError>> + Send;
    fn find(&mut self, organization_id: OrganizationId, id: ProviderKeyId)
        -> impl Future<Output = Result<Option<ProviderKey>, CoreError>> + Send;
    fn insert(&mut self, key: &ProviderKey) -> impl Future<Output = Result<(), CoreError>> + Send;
    fn update(&mut self, key: &ProviderKey) -> impl Future<Output = Result<(), CoreError>> + Send;
    fn delete(&mut self, organization_id: OrganizationId, id: ProviderKeyId)
        -> impl Future<Output = Result<bool, CoreError>> + Send;
    fn strategy(&mut self, organization_id: OrganizationId, scope: &KeyScope, kind: ProviderKind)
        -> impl Future<Output = Result<RoutingStrategy, CoreError>> + Send;
    fn set_strategy(&mut self, organization_id: OrganizationId, scope: &KeyScope, kind: ProviderKind, strategy: RoutingStrategy)
        -> impl Future<Output = Result<(), CoreError>> + Send;
    fn cool_down(&mut self, organization_id: OrganizationId, id: ProviderKeyId, until: DateTime<Utc>)
        -> impl Future<Output = Result<(), CoreError>> + Send;
    fn mark_used(&mut self, organization_id: OrganizationId, id: ProviderKeyId, at: DateTime<Utc>)
        -> impl Future<Output = Result<(), CoreError>> + Send;
}

// apps/egress-proxy/src/credentials.rs : remplace executor_key
fn executor_keys(&self, provider: ProviderKind, organization_id: OrganizationId, initiated_by: Option<&str>)
    -> impl Future<Output = Result<Vec<(ProviderKeyId, SecretToken)>, CredentialsError>> + Send;
```

```sql
-- migrations/20261219000002_provider_keys.up.sql (esquisse, détail laissé à l'implémentation)
-- provider_credentials et user_provider_credentials : id UUID PK (gen_random_uuid() pour l'existant),
--   label TEXT NOT NULL DEFAULT '', priority SMALLINT NOT NULL DEFAULT 0 CHECK (priority BETWEEN 0 AND 100),
--   enabled BOOLEAN NOT NULL DEFAULT true, cooldown_until TIMESTAMPTZ, last_used_at TIMESTAMPTZ ;
--   index (organization_id, kind) et (organization_id, subject, kind).
-- user_provider_preferences (organization_id, subject, kind, default_model, is_default), PK (organization_id, subject, kind),
--   un seul is_default par (organization_id, subject) ; rempli depuis user_provider_credentials, colonnes retirées ensuite.
-- provider_routing (organization_id, subject NULL, kind, strategy CHECK IN ('priority','round_robin')),
--   unicité sur (organization_id, kind) WHERE subject IS NULL et sur (organization_id, subject, kind) WHERE subject IS NOT NULL.
-- run_steps : provider_key_id UUID NULL, skipped_keys JSONB NULL.
```

Workstreams
  | # | Mission | Dépend de | Fichiers possédés |
  |---|---|---|---|
  | 2a | Domaine, migration, repositories, use cases, `candidates` | — | `libs/common`, `libs/core/src/{domain,infrastructure,application}/{provider,user_provider}*`, migration |
  | 2b | Routes HTTP et OpenAPI | 2a | `libs/handlers-providers/**`, tests |
  | 2c | Classement des erreurs, bascule dans le worker, `run_steps` | 2a | `libs/runtime-rig/**`, `libs/core/src/application/{pipeline,agent_task_pipeline}.rs`, `libs/core/src/domain/run/**` |
  | 2d | Bascule dans le proxy | 2a | `apps/egress-proxy/**` |
  | 2e | Console | 2b (client régénéré) | `apps/console/src/domain/settings/**` ou équivalent |
  2b, 2c et 2d tournent en parallèle, chacun avec son `CARGO_TARGET_DIR`. Fichiers gardés par l'orchestrateur : `migrations/`, les `mod.rs` de `libs/core`, `Cargo.toml`, `apps/api/src/router.rs`, `apps/api/src/openapi.rs`. Régénérés à l'intégration : `.sqlx/`, `Cargo.lock`, `apps/console/src/api/api.client.ts`.

Risks / open questions
  - Les routes par fournisseur disparaissent : un script qui les appelle casse. La console est mise à jour dans la même PR.
  - Le proxy ne partage pas ses pauses entre réplicas : chaque réplica réapprend un 429. Acceptable, c'est une optimisation.

Verify (exit)
```bash
cargo fmt --all --check
SQLX_OFFLINE=true cargo clippy --workspace --all-targets -- -D warnings
SQLX_OFFLINE=true cargo test --workspace --lib --bins
DATABASE_URL=postgres://matos:matos@localhost:5442/matos_test REQUIRE_DATABASE_URL=1 \
  SQLX_OFFLINE=true cargo test -p matos-core -p matos-handlers-providers -p matos-egress-proxy -p matos-runtime-rig --tests -- --test-threads=1
cd apps/console && corepack pnpm check && corepack pnpm test && corepack pnpm build
```
