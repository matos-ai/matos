#![allow(clippy::unwrap_used)]

use chrono::{SubsecRound, Utc};
use matos_common::{OrganizationId, RoutineId};
use matos_core::{
    MatosUseCase,
    domain::{
        agent::SecretToken,
        agent_identity::{AgentIdentity, ProvisionedClient, ports::AgentIdentityRepository},
        authorization::Subject,
        card::attributes::Priority,
        crew::{CrewAgent, service::CreateAgent},
        routine::{
            IfMissed, IfOpen,
            github::GithubTriggerSpec,
            service::{AddTrigger, CreateRoutine},
        },
    },
    infrastructure::{
        agent_identity::postgres::PgAgentIdentityRepository, crypto::SecretCipher, postgres,
    },
};
use serde_json::{Value, json};
use sqlx::PgPool;
use tokio::sync::Mutex;
use uuid::Uuid;

const BATCH: i64 = 1_000;

/// A tick claims every organization's deliveries: the tests take turns.
static TICKS: Mutex<()> = Mutex::const_new(());

fn database_url() -> Option<String> {
    match std::env::var("DATABASE_URL") {
        Ok(url) => Some(url),
        Err(_) if std::env::var("REQUIRE_DATABASE_URL").as_deref() == Ok("1") => {
            panic!("DATABASE_URL is required when REQUIRE_DATABASE_URL=1")
        }
        Err(_) => None,
    }
}

struct Fixture {
    pool: PgPool,
    usecase: MatosUseCase,
    organization_id: OrganizationId,
    installation_id: i64,
}

#[derive(Debug, sqlx::FromRow)]
struct Passage {
    status: String,
    origin: String,
    subject: Option<String>,
    card_id: Option<Uuid>,
    reason: Option<String>,
}

async fn fixture() -> Option<Fixture> {
    let Some(url) = database_url() else {
        eprintln!("skipped: DATABASE_URL is unset");
        return None;
    };
    let pool = postgres::connect(&url, 5).await.unwrap();
    let id = Uuid::now_v7();
    let slug = format!("test-{}", id.simple());
    sqlx::query(
        "INSERT INTO organizations (id, slug, name, issuer_url) VALUES ($1, $2, 'Test', $3)",
    )
    .bind(id)
    .bind(&slug)
    .bind(format!("http://idp.test/realms/{slug}"))
    .execute(&pool)
    .await
    .unwrap();
    let installation_id = (Uuid::now_v7().as_u128() & 0x3FFF_FFFF_FFFF_FFFF) as i64;
    sqlx::query(
        "INSERT INTO github_installations (organization_id, installation_id, account_login, created_by, created_at)
         VALUES ($1, $2, 'acme', 'user-1', now())",
    )
    .bind(id)
    .bind(installation_id)
    .execute(&pool)
    .await
    .unwrap();
    let usecase = MatosUseCase::with_test_policies(pool.clone())
        .with_cipher(SecretCipher::new(&[1u8; 32]).unwrap())
        .with_secrets_cipher(SecretCipher::new(&[2u8; 32]).unwrap());
    Some(Fixture {
        pool,
        usecase,
        organization_id: OrganizationId(id),
        installation_id,
    })
}

impl Fixture {
    fn subject(&self) -> Subject {
        Subject {
            id: "user-1".into(),
            organization_id: self.organization_id,
            actor: None,
            is_admin: false,
        }
    }

    async fn agent(&self, repositories: &[&str]) -> CrewAgent {
        let agent = self
            .usecase
            .create_crew_agent(
                Subject {
                    is_admin: true,
                    ..self.subject()
                },
                CreateAgent {
                    slug: "relecteur".into(),
                    name: "Relecteur".into(),
                    role: String::new(),
                    description: String::new(),
                    model: String::new(),
                    hue: 0,
                    reports_to: None,
                    instructions: "Tu relis.".into(),
                    connector_grants: vec![],
                    repository_grants: repositories.iter().map(|r| (*r).to_owned()).collect(),
                },
            )
            .await
            .unwrap();
        activate_identity(&self.pool, &SecretCipher::new(&[2u8; 32]).unwrap(), &agent).await;
        agent
    }

    async fn routine(
        &self,
        agent: &CrewAgent,
        if_open: IfOpen,
        github: GithubTriggerSpec,
    ) -> RoutineId {
        let routine = self
            .usecase
            .create_routine(
                self.subject(),
                CreateRoutine {
                    slug: None,
                    name: "Review".into(),
                    prompt: "Relis la pull request.".into(),
                    agent_id: agent.id,
                    project_id: None,
                    priority: Priority::Normal,
                    title_template: None,
                    timezone: None,
                    enabled: true,
                    if_open,
                    if_missed: IfMissed::Skip,
                    allow_writes: false,
                    schedule: None,
                },
            )
            .await
            .unwrap()
            .routine
            .id;
        self.usecase
            .add_routine_trigger(
                self.subject(),
                routine,
                AddTrigger {
                    kind: "github".into(),
                    enabled: true,
                    schedule: None,
                    github: Some(github),
                },
            )
            .await
            .unwrap();
        routine
    }

    /// Stands in for the webhook: queues a delivery.
    async fn deliver(&self, event: &str, mut payload: Value) -> String {
        payload["installation"] = json!({"id": self.installation_id});
        let delivery = Uuid::now_v7().to_string();
        sqlx::query(
            "INSERT INTO github_routine_events (delivery_id, event, installation_id, payload, status, received_at)
             VALUES ($1, $2, $3, $4, 'pending', now())",
        )
        .bind(&delivery)
        .bind(event)
        .bind(self.installation_id)
        .bind(payload)
        .execute(&self.pool)
        .await
        .unwrap();
        let _turn = TICKS.lock().await;
        self.usecase
            .tick_github_events(Utc::now().trunc_subsecs(6), BATCH)
            .await
            .unwrap();
        delivery
    }

    async fn settled(&self, delivery: &str) -> (String, Option<String>, bool) {
        sqlx::query_as(
            "SELECT status, reason, payload IS NULL FROM github_routine_events WHERE delivery_id = $1",
        )
        .bind(delivery)
        .fetch_one(&self.pool)
        .await
        .unwrap()
    }

    async fn passages(&self, routine: RoutineId) -> Vec<Passage> {
        sqlx::query_as(
            "SELECT status, origin, subject, card_id, reason FROM routine_runs
             WHERE routine_id = $1 ORDER BY started_at, id",
        )
        .bind(routine.0)
        .fetch_all(&self.pool)
        .await
        .unwrap()
    }

    async fn card(&self, card: Uuid) -> (String, String, Vec<String>) {
        sqlx::query_as("SELECT title, description, repositories FROM cards WHERE id = $1")
            .bind(card)
            .fetch_one(&self.pool)
            .await
            .unwrap()
    }
}

fn trigger(event: &str) -> GithubTriggerSpec {
    GithubTriggerSpec {
        event: event.into(),
        label: None,
        command: None,
        repositories: Vec::new(),
        base_branch: None,
        skip_drafts: true,
        reply: true,
    }
}

fn pull_request(repository: &str, number: i64, action: &str, association: &str) -> Value {
    json!({
        "action": action,
        "repository": {"full_name": repository},
        "sender": {"login": "alice", "type": "User"},
        "pull_request": {
            "number": number,
            "title": "Ajoute la migration",
            "body": "Corps de la PR",
            "html_url": format!("https://github.com/{repository}/pull/{number}"),
            "user": {"login": "alice", "type": "User"},
            "author_association": association,
            "labels": [],
            "draft": false,
            "head": {"ref": "feat/x"},
            "base": {"ref": "main"},
        },
    })
}

#[tokio::test]
async fn an_opened_pull_request_starts_the_review_routine_on_its_repository() {
    let Some(fixture) = fixture().await else {
        return;
    };
    let agent = fixture.agent(&["acme/api"]).await;
    let routine = fixture
        .routine(&agent, IfOpen::Skip, trigger("pull_request_opened"))
        .await;

    let delivery = fixture
        .deliver(
            "pull_request",
            pull_request("acme/api", 12, "opened", "MEMBER"),
        )
        .await;

    let passages = fixture.passages(routine).await;
    assert_eq!(passages.len(), 1, "{passages:?}");
    assert_eq!(passages[0].status, "created", "{passages:?}");
    assert_eq!(passages[0].origin, "github");
    assert_eq!(passages[0].subject.as_deref(), Some("acme/api#12"));
    let (title, description, repositories) = fixture.card(passages[0].card_id.unwrap()).await;
    assert!(
        title.starts_with("Review · ") && title.ends_with(" · acme/api#12"),
        "{title}"
    );
    assert!(description.starts_with("Relis la pull request.\n\n---\nÉvénement GitHub."));
    assert!(
        description.contains("<<<\nCorps de la PR\n>>>"),
        "{description}"
    );
    assert_eq!(repositories, vec!["acme/api".to_owned()]);
    let (status, _, dropped) = fixture.settled(&delivery).await;
    assert_eq!(status, "handled");
    assert!(dropped, "the payload of a settled delivery is dropped");
}

#[tokio::test]
async fn a_bot_or_an_outside_contributor_starts_nothing() {
    let Some(fixture) = fixture().await else {
        return;
    };
    let agent = fixture.agent(&["acme/api"]).await;
    let routine = fixture
        .routine(&agent, IfOpen::Always, trigger("mention"))
        .await;
    let comment = |body: &str, association: &str, kind: &str| {
        json!({
            "action": "created",
            "repository": {"full_name": "acme/api"},
            "sender": {"login": "matos-acme[bot]", "type": kind},
            "issue": {
                "number": 3,
                "title": "Bug",
                "html_url": "https://github.com/acme/api/issues/3",
                "user": {"login": "dave", "type": "User"},
            },
            "comment": {"body": body, "html_url": "", "author_association": association},
        })
    };

    let by_bot = fixture
        .deliver("issue_comment", comment("/matos regarde", "NONE", "Bot"))
        .await;
    let outsider = fixture
        .deliver(
            "issue_comment",
            comment("/matos regarde", "CONTRIBUTOR", "User"),
        )
        .await;

    assert!(fixture.passages(routine).await.is_empty());
    assert_eq!(
        fixture.settled(&by_bot).await.1.as_deref(),
        Some("émis par un bot")
    );
    assert_eq!(fixture.settled(&outsider).await.0, "ignored");
}

#[tokio::test]
async fn if_open_holds_per_pull_request_not_per_routine() {
    let Some(fixture) = fixture().await else {
        return;
    };
    let agent = fixture.agent(&["acme/api"]).await;
    let routine = fixture
        .routine(&agent, IfOpen::Queue, trigger("pull_request_opened"))
        .await;

    for (number, action) in [(12, "opened"), (13, "opened"), (12, "reopened")] {
        fixture
            .deliver(
                "pull_request",
                pull_request("acme/api", number, action, "OWNER"),
            )
            .await;
    }

    let passages = fixture.passages(routine).await;
    let statuses: Vec<(&str, Option<&str>)> = passages
        .iter()
        .map(|passage| (passage.status.as_str(), passage.subject.as_deref()))
        .collect();
    assert_eq!(
        statuses,
        vec![
            ("created", Some("acme/api#12")),
            ("created", Some("acme/api#13")),
            ("skipped", Some("acme/api#12")),
        ]
    );
    assert_eq!(
        passages[2].reason.as_deref(),
        Some("la tâche de cette issue ou pull request est encore ouverte")
    );
}

#[tokio::test]
async fn a_repository_the_agent_may_not_use_skips_the_passage() {
    let Some(fixture) = fixture().await else {
        return;
    };
    let agent = fixture.agent(&["acme/api"]).await;
    let routine = fixture
        .routine(&agent, IfOpen::Always, trigger("pull_request_opened"))
        .await;

    fixture
        .deliver(
            "pull_request",
            pull_request("acme/web", 4, "opened", "MEMBER"),
        )
        .await;

    let passages = fixture.passages(routine).await;
    assert_eq!(passages.len(), 1);
    assert_eq!(passages[0].status, "skipped");
    assert_eq!(
        passages[0].reason.as_deref(),
        Some("dépôt non autorisé pour l'agent")
    );
    assert!(passages[0].card_id.is_none());
}

#[tokio::test]
async fn a_disabled_trigger_or_another_event_matches_nothing() {
    let Some(fixture) = fixture().await else {
        return;
    };
    let agent = fixture.agent(&["acme/api"]).await;
    let routine = fixture
        .routine(&agent, IfOpen::Always, trigger("issue_opened"))
        .await;

    let delivery = fixture
        .deliver(
            "pull_request",
            pull_request("acme/api", 5, "opened", "MEMBER"),
        )
        .await;

    assert!(fixture.passages(routine).await.is_empty());
    assert_eq!(
        fixture.settled(&delivery).await.1.as_deref(),
        Some("aucune routine ne correspond")
    );
}

/// Stands in for the worker's sweep: an agent runs only once FerrisKey holds
/// its client.
async fn activate_identity(pool: &PgPool, secrets: &SecretCipher, agent: &CrewAgent) {
    let now = chrono::Utc::now();
    let identity = AgentIdentity::pending(agent.organization_id, agent.id, now).activated(
        ProvisionedClient {
            client_uuid: "fk-test".into(),
            secret: SecretToken::new("agent-secret"),
        },
        now,
    );
    postgres::with_tx(pool, async |tx| {
        PgAgentIdentityRepository::new(&tx, Some(secrets))
            .upsert(&identity)
            .await
    })
    .await
    .unwrap();
}
