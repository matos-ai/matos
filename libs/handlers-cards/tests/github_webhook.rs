#![allow(clippy::unwrap_used)]

use std::sync::Arc;

use matos_auth::{AcceptedClients, FerrisKeyVerifier};
use matos_core::{
    MatosUseCase,
    domain::{agent::SecretToken, review_relaunch::signature::sign},
    infrastructure::postgres,
};
use matos_github::{GithubApps, GithubBases};
use matos_handlers::AppState;
use serde_json::{Value, json};
use sqlx::PgPool;
use tokio::net::TcpListener;
use uuid::Uuid;

const SECRET: &str = "webhook-secret";

fn database_url() -> Option<String> {
    match std::env::var("DATABASE_URL") {
        Ok(url) => Some(url),
        Err(_) if std::env::var("REQUIRE_DATABASE_URL").as_deref() == Ok("1") => {
            panic!("DATABASE_URL is required when REQUIRE_DATABASE_URL=1")
        }
        Err(_) => None,
    }
}

async fn serve(secret: Option<&str>) -> Option<(String, PgPool)> {
    let Some(url) = database_url() else {
        eprintln!("skipped: DATABASE_URL is unset");
        return None;
    };
    let pool = postgres::connect(&url, 2).await.unwrap();
    let usecase = MatosUseCase::with_test_policies(pool.clone());
    let github = Arc::new(
        GithubApps::new(
            usecase.clone(),
            GithubBases {
                api_base: "http://127.0.0.1:1".into(),
                web_base: "http://127.0.0.1:1".into(),
            },
        )
        .unwrap(),
    );
    let state = AppState {
        usecase,
        verifier: FerrisKeyVerifier::new(AcceptedClients::new(["matos-console"])),
        delegation: None,
    };
    let app =
        matos_handlers_cards::hooks_router(github, secret.map(SecretToken::new)).with_state(state);
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    tokio::spawn(async move { axum::serve(listener, app).await });
    Some((format!("http://{address}/api/v1/github/webhook"), pool))
}

async fn deliver(
    url: &str,
    event: &str,
    delivery: &str,
    body: &[u8],
    signature: Option<String>,
) -> (u16, Value) {
    let mut request = reqwest::Client::new()
        .post(url)
        .header("content-type", "application/json")
        .header("x-github-event", event)
        .header("x-github-delivery", delivery)
        .body(body.to_vec());
    if let Some(signature) = signature {
        request = request.header("x-hub-signature-256", signature);
    }
    let response = request.send().await.unwrap();
    let status = response.status().as_u16();
    (status, response.json().await.unwrap_or(Value::Null))
}

async fn stored(pool: &PgPool, delivery: &str) -> i64 {
    sqlx::query_scalar("SELECT count(*) FROM github_webhook_deliveries WHERE delivery_id = $1")
        .bind(delivery)
        .fetch_one(pool)
        .await
        .unwrap()
}

fn suite() -> Vec<u8> {
    serde_json::to_vec(&json!({
        "action": "completed",
        "installation": {"id": 1},
        "repository": {"full_name": "acme/web"},
        "sender": {"login": "octocat", "type": "User"},
        "check_suite": {
            "head_sha": "abc123",
            "conclusion": "failure",
            "pull_requests": [{"number": 4, "head": {"ref": "x", "sha": "abc123"}}],
        },
    }))
    .unwrap()
}

#[tokio::test]
async fn a_bad_or_missing_signature_is_refused_before_anything_is_stored() {
    let Some((url, pool)) = serve(Some(SECRET)).await else {
        return;
    };
    let body = suite();
    let delivery = Uuid::now_v7().to_string();
    for signature in [
        None,
        Some(sign(b"another secret", &body)),
        Some("sha256=00".to_owned()),
    ] {
        let (status, error) = deliver(&url, "check_suite", &delivery, &body, signature).await;
        assert_eq!(status, 401);
        assert_eq!(error["code"], "unauthorized");
    }
    assert_eq!(stored(&pool, &delivery).await, 0);
}

#[tokio::test]
async fn a_new_delivery_is_processed_and_a_repeated_one_ignored() {
    let Some((url, pool)) = serve(Some(SECRET)).await else {
        return;
    };
    let body = suite();
    let delivery = Uuid::now_v7().to_string();
    let signature = sign(SECRET.as_bytes(), &body);

    let (status, first) = deliver(
        &url,
        "check_suite",
        &delivery,
        &body,
        Some(signature.clone()),
    )
    .await;
    assert_eq!(status, 202);
    assert_eq!(first["outcome"], "ignored");
    assert_eq!(stored(&pool, &delivery).await, 1);

    let (status, again) = deliver(&url, "check_suite", &delivery, &body, Some(signature)).await;
    assert_eq!(status, 200);
    assert_eq!(again["outcome"], "duplicate");
    assert_eq!(stored(&pool, &delivery).await, 1);
}

#[tokio::test]
async fn an_unknown_event_is_accepted_and_does_nothing() {
    let Some((url, _)) = serve(Some(SECRET)).await else {
        return;
    };
    let body = br#"{"zen":"Keep it logically awesome."}"#;
    let (status, outcome) = deliver(
        &url,
        "ping",
        &Uuid::now_v7().to_string(),
        body,
        Some(sign(SECRET.as_bytes(), body)),
    )
    .await;
    assert_eq!(status, 202);
    assert_eq!(outcome["outcome"], "ignored");
}

#[tokio::test]
async fn without_a_secret_the_hook_does_not_exist() {
    let Some((url, _)) = serve(None).await else {
        return;
    };
    let body = suite();
    let (status, _) = deliver(
        &url,
        "check_suite",
        &Uuid::now_v7().to_string(),
        &body,
        Some(sign(SECRET.as_bytes(), &body)),
    )
    .await;
    assert_eq!(status, 404);
}

#[tokio::test]
async fn a_body_over_one_mebibyte_is_refused() {
    let Some((url, _)) = serve(Some(SECRET)).await else {
        return;
    };
    let body = vec![b' '; 1024 * 1024 + 1];
    let (status, _) = deliver(
        &url,
        "check_suite",
        &Uuid::now_v7().to_string(),
        &body,
        Some(sign(SECRET.as_bytes(), &body)),
    )
    .await;
    assert_eq!(status, 413);
}
