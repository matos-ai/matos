pub mod decide_approval;
pub mod envelopes;
pub mod get_approval;
pub mod list_approvals;
pub mod response;

use std::sync::Arc;

use axum::{Extension, Router};
use axum_extra::routing::RouterExt;
use matos_github::GithubApps;
use matos_handlers::AppState;

use crate::decide_approval::CodeHostHandle;

pub const TAG: &str = "approvals";

pub fn router(github: Arc<GithubApps>) -> Router<AppState> {
    Router::new()
        .typed_get(list_approvals::handler)
        .typed_get(get_approval::handler)
        .typed_post(decide_approval::handler)
        .typed_get(envelopes::list_handler)
        .typed_post(envelopes::create_handler)
        .typed_delete(envelopes::revoke_handler)
        .layer(Extension(CodeHostHandle(github)))
}
