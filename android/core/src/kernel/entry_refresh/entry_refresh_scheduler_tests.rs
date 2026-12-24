//! The expectations of the web `entry_refresh_scheduler.test.ts`.
use std::sync::{Arc, Mutex};

use super::entry_refresh_constants::{
    REFRESH_BATCH_IDS_MAX, REFRESH_FAILURE_COOL_OFF_MILLISECONDS, REFRESH_OPENED_AGE_MILLISECONDS,
    REFRESH_OPENED_WINDOW_MILLISECONDS, REFRESH_VISIBLE_DWELL_MILLISECONDS,
};
use super::entry_refresh_scheduler::{EntryRefreshScheduler, RefreshPriority};
use crate::kernel::locking::lock_ignoring_poison;
use crate::kernel::log::{LogChannel, LogLevel, LogSink};

const FIRST_ID: u32 = 1;
const SECOND_ID: u32 = 2;
const THIRD_ID: u32 = 3;
const ALMOST_DWELLED: u64 = REFRESH_VISIBLE_DWELL_MILLISECONDS - 1;
const OFFLINE: &str = "offline";

#[derive(Default)]
struct RecordingSink(Mutex<Vec<String>>);

impl LogSink for RecordingSink {
    fn write_log(&self, _level: LogLevel, _code: &str, message: &str) {
        lock_ignoring_poison(&self.0).push(message.to_owned());
    }
}

struct Run {
    scheduler: EntryRefreshScheduler,
    log_channel: LogChannel,
    now: u64,
    batches: Vec<Vec<u32>>,
    /// `None` leaves every request unanswered.
    answer: Option<Result<(), &'static str>>,
}

impl Run {
    fn start(answer: Option<Result<(), &'static str>>) -> Self {
        Self {
            scheduler: EntryRefreshScheduler::default(),
            log_channel: LogChannel::default(),
            now: 0,
            batches: Vec::new(),
            answer,
        }
    }

    fn pass(&mut self, milliseconds: u64) {
        self.now += milliseconds;
        while let Some(media_ids) = self.scheduler.take_due_batch(self.now) {
            self.batches.push(media_ids);
            let Some(outcome) = self.answer else { return };
            self.scheduler.finish_batch(outcome, self.now, &self.log_channel);
        }
    }

    fn see(&mut self, media_id: u32) {
        self.scheduler
            .request_refresh(media_id, RefreshPriority::Visible, self.now);
    }

    fn open_all(&mut self, media_ids: &[u32]) {
        for &media_id in media_ids {
            self.scheduler
                .request_refresh(media_id, RefreshPriority::Opened, self.now);
        }
        self.pass(REFRESH_OPENED_WINDOW_MILLISECONDS);
    }

    fn open_and_count(&mut self, media_id: u32) -> usize {
        self.open_all(&[media_id]);
        self.batches.len()
    }
}

#[test]
fn ids_asked_inside_the_window_become_one_request_opened_first() {
    let mut run = Run::start(Some(Ok(())));
    run.see(THIRD_ID);
    run.open_all(&[FIRST_ID, FIRST_ID, SECOND_ID]);
    assert_eq!(run.batches, [[FIRST_ID, SECOND_ID, THIRD_ID]]);
}

#[test]
fn cards_in_view_wait_until_scrolling_rests() {
    let mut run = Run::start(Some(Ok(())));
    run.see(FIRST_ID);
    run.see(SECOND_ID);
    run.scheduler.withdraw_visible(SECOND_ID);
    run.pass(ALMOST_DWELLED);
    run.scheduler.report_scroll_movement(run.now);
    run.pass(ALMOST_DWELLED);
    assert!(run.batches.is_empty());
    assert_eq!(run.scheduler.next_wake_at(), Some(run.now + 1));
    run.pass(1);
    assert_eq!(run.batches, [[FIRST_ID]]);
}

#[test]
fn a_fresh_entry_is_skipped_until_the_age_of_its_trigger_has_passed() {
    let mut run = Run::start(Some(Ok(())));
    assert_eq!(run.open_and_count(FIRST_ID), 1);
    assert_eq!(run.open_and_count(FIRST_ID), 1);
    run.pass(REFRESH_OPENED_AGE_MILLISECONDS);
    run.see(FIRST_ID);
    run.pass(REFRESH_VISIBLE_DWELL_MILLISECONDS);
    assert_eq!(run.batches.len(), 1);
    assert_eq!(run.open_and_count(FIRST_ID), 2);
}

#[test]
fn a_failure_is_only_logged_and_asked_again_after_the_cool_off() {
    let sink = Arc::new(RecordingSink::default());
    let mut run = Run::start(Some(Err(OFFLINE)));
    run.log_channel.install_sink(Some(sink.clone()));
    assert_eq!(run.open_and_count(SECOND_ID), 1);
    assert_eq!(run.open_and_count(SECOND_ID), 1);
    run.pass(REFRESH_FAILURE_COOL_OFF_MILLISECONDS);
    assert_eq!(run.open_and_count(SECOND_ID), 2);
    assert_eq!(*lock_ignoring_poison(&sink.0), [OFFLINE, OFFLINE]);
}

#[test]
fn one_capped_request_runs_at_a_time_and_an_asked_id_is_not_asked_again() {
    let mut run = Run::start(None);
    let cap = u32::try_from(REFRESH_BATCH_IDS_MAX).unwrap_or(u32::MAX);
    let media_ids: Vec<u32> = (0..=cap).collect();
    run.open_all(&media_ids);
    run.open_all(&[FIRST_ID]);
    assert_eq!(run.batches, [media_ids[..REFRESH_BATCH_IDS_MAX].to_vec()]);
    run.scheduler.finish_batch(Ok(()), run.now, &run.log_channel);
    run.pass(0);
    assert_eq!(run.batches.last(), Some(&vec![cap]));
}
