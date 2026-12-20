#![allow(clippy::unwrap_used, clippy::expect_used)]

use std::{
    str::FromStr,
    sync::{
        Arc,
        atomic::{AtomicUsize, Ordering},
    },
};

use axum::{Router, extract::State, http::StatusCode, routing::any};
use chrono::Utc;
use matos_common::{OrganizationId, ProviderKeyId, RunId};
use matos_core::{
    MatosUseCase,
    domain::{
        agent::SecretToken,
        budget::ReservationStatus,
        execution::{ExecutionMode, RepositoryRef, TaskGrant},
        github_user::GitIdentity,
        provider::ProviderKind,
    },
};
use matos_egress_proxy::{
    Credentials, CredentialsError, Proxy, ProxyConfig, RegistryConfig, router,
};
use sqlx::{
    PgPool,
    postgres::{PgConnectOptions, PgPoolOptions},
};
use tokio::net::TcpListener;
use uuid::Uuid;

const ROLE_SQL: &str = include_str!("../../../deploy/postgres/egress-proxy-role.sql");
const ROLE: &str = "matos_egress_proxy";
const PASSWORD: &str = "proxy-budget-test";
const TOKEN: &str = "task-token-budget";
const MODEL: &str = "claude-sonnet-5-5";
const BODY: &str = r#"{"model":"claude-sonnet-5-5","max_tokens":1024,"messages":[]}"#;

fn database_url() -> Option<String> {
    match std::env::var("DATABASE_URL") {
        Ok(url) => Some(url),
        Err(_) if std::env::var("REQUIRE_DATABASE_URL").as_deref() == Ok("1") => {
            panic!("DATABASE_URL is required when REQUIRE_DATABASE_URL=1")
        }
        Err(_) => None,
    }
}

fn sha256(token: &str) -> [u8; 32] {
    use aws_lc_rs::digest;
    let mut out = [0u8; 32];
    out.copy_from_slice(digest::digest(&digest::SHA256, token.as_bytes()).as_ref());
    out
}

struct Database {
    grant: TaskGrant,
    usecase: MatosUseCase,
}

impl Credentials for Database {
    async fn grant(&self, token_sha256: [u8; 32]) -> Result<Option<TaskGrant>, CredentialsError> {
        Ok((token_sha256 == sha256(TOKEN)).then(|| self.grant.clone()))
    }

    async fn executor_keys(
        &self,
        _: ProviderKind,
        _: OrganizationId,
        _: Option<&str>,
    ) -> Result<Vec<(ProviderKeyId, SecretToken)>, CredentialsError> {
        Ok(vec![(
            ProviderKeyId(Uuid::now_v7()),
            SecretToken::new("sk-ant-real"),
        )])
    }

    async fn pause_key(
        &self,
        _: OrganizationId,
        _: ProviderKeyId,
        _: chrono::DateTime<Utc>,
    ) -> Result<(), CredentialsError> {
        Ok(())
    }

    async fn record_key(
        &self,
        _: RunId,
        _: OrganizationId,
        _: ProviderKeyId,
    ) -> Result<(), CredentialsError> {
        Ok(())
    }

    async fn github_token(
        &self,
        _: OrganizationId,
        _: &RepositoryRef,
        _: ExecutionMode,
    ) -> Result<Option<SecretToken>, CredentialsError> {
        Ok(None)
    }

    async fn member_github_token(
        &self,
        _: OrganizationId,
        _: &str,
    ) -> Result<Option<SecretToken>, CredentialsError> {
        Ok(None)
    }

    async fn reserve(
        &self,
        run_id: RunId,
        organization_id: OrganizationId,
        estimate_micros: i64,
    ) -> Result<ReservationStatus, CredentialsError> {
        self.usecase
            .reserve_for_run(run_id, organization_id, estimate_micros)
            .await
            .map_err(|error| CredentialsError(error.to_string()))
    }
}

struct World {
    owner: PgPool,
    usecase: MatosUseCase,
    proxy_url: String,
    upstream_hits: Arc<AtomicUsize>,
    run_id: RunId,
}

async fn count(State(hits): State<Arc<AtomicUsize>>) -> StatusCode {
    hits.fetch_add(1, Ordering::SeqCst);
    StatusCode::OK
}

async fn serve(app: Router) -> String {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(async move {
        axum::serve(listener, app).await.unwrap();
    });
    format!("http://{addr}")
}

async fn world(limit_cents: i64) -> Option<World> {
    let url = database_url().or_else(|| {
        eprintln!("skipped: DATABASE_URL is unset");
        None
    })?;
    let owner = PgPool::connect(&url).await.unwrap();
    sqlx::raw_sql(ROLE_SQL).execute(&owner).await.unwrap();
    sqlx::query(&format!("ALTER ROLE {ROLE} PASSWORD '{PASSWORD}'"))
        .execute(&owner)
        .await
        .unwrap();
    let options = PgConnectOptions::from_str(&url)
        .unwrap()
        .username(ROLE)
        .password(PASSWORD);
    let proxy_pool = PgPoolOptions::new()
        .max_connections(2)
        .connect_with(options)
        .await
        .unwrap();

    let organization = Uuid::now_v7();
    let transcript = Uuid::now_v7();
    let run_id = RunId::new();
    sqlx::query(
        "INSERT INTO organizations (id, slug, name, issuer_url) VALUES ($1, $2, 'Test', $3)",
    )
    .bind(organization)
    .bind(format!("test-{}", organization.simple()))
    .bind(format!("http://idp.test/realms/{organization}"))
    .execute(&owner)
    .await
    .unwrap();
    sqlx::query("INSERT INTO transcripts (id, organization_id, submitted_by, title, body, created_at) VALUES ($1, $2, 'u', 't', 'b', now())")
        .bind(transcript)
        .bind(organization)
        .execute(&owner)
        .await
        .unwrap();
    sqlx::query("INSERT INTO runs (id, organization_id, transcript_id, initiated_by, status, pipeline, created_at, started_at) VALUES ($1, $2, $3, 'u', 'running', '{extract}', now(), now())")
        .bind(run_id.0)
        .bind(organization)
        .bind(transcript)
        .execute(&owner)
        .await
        .unwrap();
    sqlx::query("INSERT INTO budgets (id, organization_id, monthly_limit_cents, updated_by, updated_at) VALUES ($1, $2, $3, 'admin', now())")
        .bind(Uuid::now_v7())
        .bind(organization)
        .bind(limit_cents)
        .execute(&owner)
        .await
        .unwrap();

    let upstream_hits = Arc::new(AtomicUsize::new(0));
    let upstream = serve(
        Router::new()
            .fallback(any(count))
            .with_state(upstream_hits.clone()),
    )
    .await;
    let grant = TaskGrant {
        run_id,
        organization_id: OrganizationId(organization),
        repository: "acme/web".parse().unwrap(),
        branch: "matos/x".into(),
        model: MODEL.into(),
        mode: ExecutionMode::Change,
        companions: Vec::new(),
        writable_repositories: Vec::new(),
        attachment_paths: Vec::new(),
        initiated_by: None,
        git_identity: GitIdentity::App,
        expires_at: Utc::now() + chrono::Duration::minutes(30),
        revoked_at: None,
    };
    let unused = "http://127.0.0.1:1".to_owned();
    let proxy = Proxy::with_http(
        Database {
            grant,
            usecase: MatosUseCase::with_test_policies(proxy_pool),
        },
        ProxyConfig {
            anthropic_base: upstream,
            openai_base: unused.clone(),
            google_base: unused.clone(),
            mistral_base: unused.clone(),
            github_base: unused.clone(),
            registries: RegistryConfig {
                crates_index_base: unused.clone(),
                crates_static_base: unused.clone(),
                npm_base: unused.clone(),
                rustup_base: unused,
                public_base: None,
            },
            attachments_base: None,
        },
        reqwest::Client::builder().no_proxy().build().unwrap(),
    );
    Some(World {
        usecase: MatosUseCase::with_test_policies(owner.clone()),
        owner,
        proxy_url: serve(router(proxy)).await,
        upstream_hits,
        run_id,
    })
}

impl World {
    async fn call(&self) -> reqwest::Response {
        reqwest::Client::builder()
            .no_proxy()
            .build()
            .unwrap()
            .post(format!("{}/anthropic/v1/messages", self.proxy_url))
            .header("x-api-key", TOKEN)
            .header("content-type", "application/json")
            .body(BODY)
            .send()
            .await
            .unwrap()
    }

    async fn reservations(&self, status: &str) -> i64 {
        sqlx::query_scalar(
            "SELECT count(*) FROM budget_reservations WHERE run_id = $1 AND status = $2",
        )
        .bind(self.run_id.0)
        .bind(status)
        .fetch_one(&self.owner)
        .await
        .unwrap()
    }
}

#[tokio::test]
async fn spec_budget_7_the_proxy_answers_402_without_an_upstream_call_and_the_run_ends_paused() {
    let Some(world) = world(1).await else { return };

    let response = world.call().await;

    assert_eq!(response.status(), 402);
    let body: serde_json::Value = response.json().await.unwrap();
    assert_eq!(body["type"], "error");
    assert_eq!(body["error"]["type"], "budget_exceeded");
    assert_eq!(world.upstream_hits.load(Ordering::SeqCst), 0);
    assert_eq!(world.reservations("refused").await, 1);

    assert!(
        world
            .usecase
            .pause_run_if_refused(world.run_id)
            .await
            .unwrap()
    );
    let (status, reason): (String, Option<String>) =
        sqlx::query_as("SELECT status, paused_reason FROM runs WHERE id = $1")
            .bind(world.run_id.0)
            .fetch_one(&world.owner)
            .await
            .unwrap();
    assert_eq!(status, "paused");
    assert_eq!(reason.as_deref(), Some("budget"));
}

#[tokio::test]
async fn a_call_with_room_is_relayed_and_leaves_a_reserved_row() {
    let Some(world) = world(100_000).await else {
        return;
    };

    let response = world.call().await;

    assert_eq!(response.status(), 200);
    assert_eq!(world.upstream_hits.load(Ordering::SeqCst), 1);
    assert_eq!(world.reservations("reserved").await, 1);
    assert_eq!(world.reservations("refused").await, 0);
}
