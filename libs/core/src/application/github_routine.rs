use chrono::{DateTime, Duration, SubsecRound, Utc};
use matos_common::{CoreError, OrganizationId};
use matos_macros::transactional;
use serde_json::Value;

use super::MatosUseCase;
use crate::domain::{
    crew::ports::CrewRepository,
    routine::{
        RoutineRun, TriggerKind,
        github::{GithubRoutineEvent, GithubSignal, Settlement, granted, installation_of, matches},
        ports::{GithubRoutineEventRepository, RoutineRepository},
        service::{GithubTriggered, Job, RoutineScheduler},
    },
};

/// A claimed delivery still pending after this was interrupted (worker stopped).
const CLAIM_TIMEOUT: Duration = Duration::minutes(15);
/// Settled deliveries are kept this long, to see what became of them.
const EVENT_RETENTION: Duration = Duration::days(7);

/// The passages one GitHub delivery started or skipped in an organization.
struct Passages {
    jobs: Vec<Job>,
    skipped: Vec<RoutineRun>,
    rate_limited: usize,
}

impl MatosUseCase {
    /// Queues a delivery that may start routines; `false` when it comes from
    /// no installation, so nothing could match it.
    #[transactional(github_routine_event)]
    pub(super) async fn queue_github_routine_event(
        &self,
        delivery_id: &str,
        event: &str,
        body: &[u8],
    ) -> Result<bool, CoreError> {
        let payload: Value = serde_json::from_slice(body).map_err(|error| {
            CoreError::Invalid(format!("the webhook payload does not decode: {error}"))
        })?;
        let Some(installation_id) = installation_of(&payload) else {
            return Ok(false);
        };
        let now = now();
        let mut github_routine_event_repository = github_routine_event_repository;
        github_routine_event_repository
            .enqueue(
                &GithubRoutineEvent {
                    delivery_id: delivery_id.to_owned(),
                    event: event.to_owned(),
                    installation_id,
                    payload,
                    received_at: now,
                },
                now - EVENT_RETENTION,
            )
            .await?;
        Ok(true)
    }

    /// One worker tick: claims up to `limit` queued deliveries, starts the
    /// passages of the GitHub triggers they match, and settles each one.
    /// Returns how many deliveries it claimed.
    pub async fn tick_github_events(
        &self,
        now: DateTime<Utc>,
        limit: i64,
    ) -> Result<usize, CoreError> {
        let events = self.claim_github_events(now, limit).await?;
        for event in &events {
            let settlement = match self.start_github_passages(event).await {
                Ok(settlement) => settlement,
                Err(error) => {
                    tracing::warn!(delivery_id = %event.delivery_id, %error, "a GitHub delivery failed");
                    Settlement::Failed(error.to_string())
                }
            };
            self.settle_github_event(&event.delivery_id, settlement)
                .await?;
        }
        Ok(events.len())
    }

    async fn start_github_passages(
        &self,
        event: &GithubRoutineEvent,
    ) -> Result<Settlement, CoreError> {
        let Some(signal) = GithubSignal::parse(&event.event, &event.payload)? else {
            return Ok(Settlement::Ignored(
                "action qu'aucun déclencheur n'écoute".into(),
            ));
        };
        if signal.actor_bot {
            return Ok(Settlement::Ignored("émis par un bot".into()));
        }
        let (mut started, mut skipped, mut rate_limited) = (0, 0, 0);
        for organization_id in self
            .installation_organizations(signal.installation_id)
            .await?
        {
            let passages = self.store_github_passages(organization_id, &signal).await?;
            skipped += passages.skipped.len();
            rate_limited += passages.rate_limited;
            for job in passages.jobs {
                self.run_routine_job(job).await?;
                started += 1;
            }
        }
        if started + skipped + rate_limited == 0 {
            return Ok(Settlement::Ignored("aucune routine ne correspond".into()));
        }
        Ok(Settlement::Handled(format!(
            "{started} passage(s) lancé(s), {skipped} ignoré(s), {rate_limited} au-delà de la limite"
        )))
    }

    #[transactional(routine, routine_run, crew_agent, emitter)]
    async fn store_github_passages(
        &self,
        organization_id: OrganizationId,
        signal: &GithubSignal,
    ) -> Result<Passages, CoreError> {
        let mut routine_repository = routine_repository;
        let mut crew_agent_repository = crew_agent_repository;
        let candidates = routine_repository.github_triggers(organization_id).await?;
        let mut scheduler =
            RoutineScheduler::new(routine_repository, routine_run_repository, emitter);
        let mut passages = Passages {
            jobs: Vec::new(),
            skipped: Vec::new(),
            rate_limited: 0,
        };
        for (routine, trigger) in candidates {
            let TriggerKind::Github(filters) = &trigger.kind else {
                continue;
            };
            if matches(filters, signal).is_err() {
                continue;
            }
            let allowed = crew_agent_repository
                .find(organization_id, routine.agent_id)
                .await?
                .is_some_and(|agent| granted(&agent.repository_grants, signal));
            match scheduler
                .trigger_github(routine, trigger, signal.clone(), allowed, now())
                .await?
            {
                Ok(GithubTriggered::Run(job)) => passages.jobs.push(*job),
                Ok(GithubTriggered::Skipped(run)) => passages.skipped.push(run),
                Err(_) => passages.rate_limited += 1,
            }
        }
        Ok(passages)
    }

    #[transactional(github_routine_event)]
    async fn claim_github_events(
        &self,
        now: DateTime<Utc>,
        limit: i64,
    ) -> Result<Vec<GithubRoutineEvent>, CoreError> {
        let mut github_routine_event_repository = github_routine_event_repository;
        github_routine_event_repository
            .claim(now, now - CLAIM_TIMEOUT, limit)
            .await
    }

    #[transactional(github_routine_event)]
    async fn settle_github_event(
        &self,
        delivery_id: &str,
        settlement: Settlement,
    ) -> Result<(), CoreError> {
        let mut github_routine_event_repository = github_routine_event_repository;
        github_routine_event_repository
            .settle(delivery_id, &settlement, now())
            .await
    }
}

fn now() -> DateTime<Utc> {
    Utc::now().trunc_subsecs(6)
}
