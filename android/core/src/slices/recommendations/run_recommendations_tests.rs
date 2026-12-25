#![cfg(test)]
use std::sync::Mutex;

use rusqlite::Connection;
use serde_json::{Value, json};

use super::feature_media_test_support::{percent, text};
use super::recommendation_tables::RECOMMENDATION_ENTRY_TABLE;
use super::run_recommendations::{RunError, RunObserver, RunReport, RunStage, run_recommendations};
use super::stored_feature_media::read_stored_feature_media;
use crate::slices::catalog::{MediaEntry, MediaEntryDetails, MediaId, store_media};
use crate::slices::user_list::{MediaListStatus, UserListEntry, UserListState, replace_user_list};
use crate::test_support::{ScratchDirectory, contract_fixture, open_scratch_store};

const POOL_SIZE: u32 = 60;
const LISTED: u32 = 40;

#[derive(Default)]
struct Recorder {
    cancelled: bool,
    stages: Vec<RunStage>,
}

impl RunObserver for Recorder {
    fn is_cancelled(&self) -> bool {
        self.cancelled
    }

    fn progressed(&mut self, stage: RunStage, _share: f64) {
        self.stages.push(stage);
    }
}

fn is_action(media_id: u32) -> bool {
    media_id.is_multiple_of(2)
}

/// Action and drama titles in turns, with no relations; only the first one has details.
fn store_catalog(connection: &mut Connection) {
    let record: Value = serde_json::from_str(contract_fixture!("media_entry_record.json")).unwrap();
    let entries: Vec<MediaEntry> = (1..=POOL_SIZE)
        .map(|media_id| {
            let mut entry = record.clone();
            entry["media_id"] = json!(media_id);
            entry["genres"] = json!([if is_action(media_id) { "Action" } else { "Drama" }]);
            entry["relations"] = json!([]);
            if media_id == 1 {
                entry["relations"] = json!([{ "relation_type": "SEQUEL", "related_media_id": 2 }]);
            }
            serde_json::from_value(entry).unwrap()
        })
        .collect();
    let details: MediaEntryDetails = serde_json::from_value(json!({
        "media_id": 1, "description": null, "banner_image": null, "trailer": null, "duration": 27,
    }))
    .unwrap();
    store_media(connection, &entries, &[details]);
}

fn store_list(connection: &mut Connection) {
    let entries: Vec<UserListEntry> = (1..=LISTED)
        .map(|media_id| UserListEntry {
            media_id: MediaId::new(media_id).unwrap(),
            list_status: MediaListStatus::Completed,
            score: percent(if is_action(media_id) { 90 } else { 30 }),
            progress: 0,
            progress_volumes: 0,
        })
        .collect();
    let state = UserListState {
        username: text("viewer"),
        user_updated_at: 1,
    };
    replace_user_list(connection, &state, &entries).unwrap();
}

fn run(store: &Mutex<Connection>, recorder: &mut Recorder) -> Result<RunReport, RunError> {
    run_recommendations(|| store.lock().unwrap(), recorder)
}

fn ranked_rows(connection: &Connection) -> u32 {
    connection
        .query_row(
            &format!("SELECT COUNT(*) FROM {RECOMMENDATION_ENTRY_TABLE}"),
            [],
            |row| row.get(0),
        )
        .unwrap()
}

#[test]
fn reads_the_stored_titles_with_their_lists() {
    let scratch = ScratchDirectory::new("run-reads");
    let mut connection = open_scratch_store(&scratch);
    store_catalog(&mut connection);
    let stored = read_stored_feature_media(&mut connection).unwrap();
    assert_eq!(stored.media.len(), POOL_SIZE as usize);
    let first = &stored.media[0];
    assert_eq!(first.duration.map(std::num::NonZeroU32::get), Some(27));
    assert_eq!(first.genres, vec![text("Drama")]);
    assert_eq!(first.relation_types.len(), 1);
    assert_eq!(stored.relation_edges[0].len(), 1);
    assert!(stored.media[1].duration.is_none() && stored.relation_edges[1].is_empty());
}

#[test]
fn trains_a_model_from_the_stored_list() {
    let scratch = ScratchDirectory::new("run-trains");
    let mut connection = open_scratch_store(&scratch);
    store_catalog(&mut connection);
    store_list(&mut connection);
    let store = Mutex::new(connection);
    let mut recorder = Recorder::default();
    let report = run(&store, &mut recorder).unwrap();
    assert!(report.is_model_trained);
    assert_eq!(report.ranked_count, POOL_SIZE as usize);
    assert_eq!(ranked_rows(&store.lock().unwrap()), POOL_SIZE);
    assert!(recorder.stages.iter().any(|stage| matches!(stage, RunStage::Model(_))));
}

#[test]
fn ranks_without_a_list_and_keeps_the_old_ranking_when_cancelled() {
    let scratch = ScratchDirectory::new("run-general");
    let mut connection = open_scratch_store(&scratch);
    store_catalog(&mut connection);
    let mut recorder = Recorder {
        cancelled: true,
        ..Recorder::default()
    };
    let store = Mutex::new(connection);
    let cancelled = run(&store, &mut recorder);
    assert!(matches!(cancelled, Err(RunError::Cancelled)));
    assert_eq!(ranked_rows(&store.lock().unwrap()), 0);
    recorder.cancelled = false;
    let report = run(&store, &mut recorder).unwrap();
    assert!(!report.is_model_trained);
    assert_eq!(ranked_rows(&store.lock().unwrap()), POOL_SIZE);
}
