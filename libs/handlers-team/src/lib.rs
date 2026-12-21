pub mod agent_identity;
pub mod agent_memory;
pub mod agent_revisions;
pub mod create_agent;
pub mod get_agent;
pub mod list_agent_templates;
pub mod list_agents;
pub mod response;
pub mod update_agent;

use axum::Router;
use axum_extra::routing::RouterExt;
use matos_handlers::AppState;

pub const TAG: &str = "team";

pub fn router() -> Router<AppState> {
    Router::new()
        .typed_get(list_agents::handler)
        .typed_get(list_agent_templates::handler)
        .typed_post(create_agent::handler)
        .typed_get(get_agent::handler)
        .typed_patch(update_agent::handler)
        .typed_get(agent_identity::handler)
        .typed_get(agent_memory::get_handler)
        .typed_put(agent_memory::put_handler)
        .typed_get(agent_revisions::list_handler)
        .typed_post(agent_revisions::restore_handler)
}
