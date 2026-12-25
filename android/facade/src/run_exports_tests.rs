use std::sync::{Arc, Mutex};

use kanshi_core::slices::catalog::MEDIA_ENTRY_TABLE;

use crate::core_facade::KanshiCore;
use crate::run_exports::{RunListener, RunOutcome};
use crate::test_support::ScratchDirectory;

#[derive(Default)]
struct RecordingListener {
    is_cancelled: bool,
    shares: Mutex<Vec<f64>>,
}

impl RunListener for RecordingListener {
    fn is_cancelled(&self) -> bool {
        self.is_cancelled
    }

    fn progressed(&self, completed_share: f64) {
        self.shares.lock().unwrap().push(completed_share);
    }
}

#[test]
fn ranks_the_stored_title_and_reports_rising_progress() {
    let scratch = ScratchDirectory::new("run-exports");
    let core = KanshiCore::open(scratch.file("store.db")).unwrap();
    core.locked_connection()
        .execute(
            &format!(
                "INSERT INTO {MEDIA_ENTRY_TABLE}
                    (media_id, updated_at, media_type, popularity, favourites, trending, cover_image)
                    VALUES (1, 0, 'ANIME', 10, 1, 0, 'https://example.com/cover.jpg')"
            ),
            [],
        )
        .unwrap();
    let cancelling = Arc::new(RecordingListener {
        is_cancelled: true,
        ..RecordingListener::default()
    });
    assert_eq!(core.run_recommendations(cancelling).unwrap(), RunOutcome::Cancelled);
    let listener = Arc::new(RecordingListener::default());
    let outcome = core.run_recommendations(listener.clone()).unwrap();
    assert_eq!(
        outcome,
        RunOutcome::Ranked {
            ranked_count: 1,
            is_model_trained: false
        }
    );
    let shares = listener.shares.lock().unwrap();
    assert!(!shares.is_empty() && shares.is_sorted());
    assert!(shares.iter().all(|share| (0.0..=1.0).contains(share)));
}
