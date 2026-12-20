use std::{collections::HashMap, sync::OnceLock};

use chrono::{DateTime, Utc};
use matos_analytics::{EventRecord, RUN_FINISHED, RUN_STARTED};
use opentelemetry::{
    KeyValue, global,
    metrics::{Counter, Histogram},
};
use uuid::Uuid;

const MAX_TRACKED_RUNS: usize = 10_000;

#[derive(Debug, Clone, PartialEq)]
pub struct RunMeasurement {
    pub status: String,
    pub duration_seconds: Option<f64>,
}

#[derive(Debug, Default)]
pub struct RunTracker {
    started: HashMap<Uuid, DateTime<Utc>>,
}

impl RunTracker {
    pub fn observe(&mut self, record: &EventRecord) -> Option<RunMeasurement> {
        match record.kind.as_str() {
            RUN_STARTED => {
                if self.started.len() < MAX_TRACKED_RUNS {
                    self.started
                        .entry(record.run_id)
                        .or_insert(record.occurred_at);
                }
                None
            }
            RUN_FINISHED => {
                let duration_seconds = self
                    .started
                    .remove(&record.run_id)
                    .and_then(|started| (record.occurred_at - started).to_std().ok())
                    .map(|elapsed| elapsed.as_secs_f64());
                Some(RunMeasurement {
                    status: record
                        .status
                        .clone()
                        .unwrap_or_else(|| "unknown".to_owned()),
                    duration_seconds,
                })
            }
            _ => None,
        }
    }
}

pub struct ExporterMetrics {
    written: Counter<u64>,
    finished: Counter<u64>,
    duration: Histogram<f64>,
}

impl ExporterMetrics {
    fn shared() -> &'static Self {
        static METRICS: OnceLock<ExporterMetrics> = OnceLock::new();
        METRICS.get_or_init(|| {
            let meter = global::meter("matos-exporter");
            ExporterMetrics {
                written: meter
                    .u64_counter("matos.analytics.events.written")
                    .with_unit("{event}")
                    .with_description("Events written to the analytics dataset")
                    .build(),
                finished: meter
                    .u64_counter("matos.runs.finished")
                    .with_unit("{run}")
                    .with_description("Runs that reached a terminal status")
                    .build(),
                duration: meter
                    .f64_histogram("matos.run.duration")
                    .with_unit("s")
                    .with_description("Time between a run's start and its end")
                    .build(),
            }
        })
    }

    pub fn events_written(count: usize) {
        Self::shared().written.add(count as u64, &[]);
    }

    pub fn run_finished(measurement: &RunMeasurement) {
        let metrics = Self::shared();
        let status = [KeyValue::new("status", measurement.status.clone())];
        metrics.finished.add(1, &status);
        if let Some(seconds) = measurement.duration_seconds {
            metrics.duration.record(seconds, &status);
        }
    }
}

#[cfg(test)]
mod tests {
    use chrono::TimeDelta;

    use super::*;

    fn record(kind: &str, run_id: Uuid, at: DateTime<Utc>, status: Option<&str>) -> EventRecord {
        EventRecord {
            event_id: Uuid::now_v7(),
            kind: kind.to_owned(),
            organization_id: Uuid::nil(),
            run_id,
            occurred_at: at,
            initiated_by: None,
            seq: None,
            step_kind: None,
            agent: None,
            model: None,
            input_tokens: None,
            output_tokens: None,
            cost_micros: None,
            latency_ms: None,
            status: status.map(str::to_owned),
            failure: None,
        }
    }

    #[test]
    fn a_finished_run_carries_its_status_and_duration() {
        let run = Uuid::now_v7();
        let start = Utc::now();
        let mut tracker = RunTracker::default();
        assert_eq!(
            tracker.observe(&record(RUN_STARTED, run, start, None)),
            None
        );
        let measurement = tracker
            .observe(&record(
                RUN_FINISHED,
                run,
                start + TimeDelta::seconds(12),
                Some("succeeded"),
            ))
            .unwrap();
        assert_eq!(measurement.status, "succeeded");
        assert_eq!(measurement.duration_seconds, Some(12.0));
    }

    #[test]
    fn a_run_without_a_known_start_has_no_duration() {
        let mut tracker = RunTracker::default();
        let measurement = tracker
            .observe(&record(
                RUN_FINISHED,
                Uuid::now_v7(),
                Utc::now(),
                Some("failed"),
            ))
            .unwrap();
        assert_eq!(measurement.status, "failed");
        assert_eq!(measurement.duration_seconds, None);
    }

    #[test]
    fn other_events_measure_nothing() {
        let mut tracker = RunTracker::default();
        assert_eq!(
            tracker.observe(&record(
                "run.step_finished",
                Uuid::now_v7(),
                Utc::now(),
                None
            )),
            None
        );
    }
}
