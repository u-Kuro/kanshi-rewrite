//! The platform loop: `take_due_batch`, fetch and store it, `finish_batch`; when there is no batch,
//! sleep until `next_wake_at` or the next event. Every `now` is read from the same clock.
use std::collections::{HashMap, HashSet};

use super::entry_refresh_constants::{
    REFRESH_BATCH_IDS_MAX, REFRESH_FAILED_LOG_CODE, REFRESH_FAILURE_COOL_OFF_MILLISECONDS,
    REFRESH_OPENED_AGE_MILLISECONDS, REFRESH_OPENED_WINDOW_MILLISECONDS, REFRESH_VISIBLE_AGE_MILLISECONDS,
    REFRESH_VISIBLE_DWELL_MILLISECONDS,
};
use crate::kernel::log::{LogChannel, LogLevel};

/// Declared in the order a batch is filled.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum RefreshPriority {
    Opened,
    Visible,
}

impl RefreshPriority {
    const fn fresh_age_milliseconds(self) -> u64 {
        match self {
            Self::Opened => REFRESH_OPENED_AGE_MILLISECONDS,
            Self::Visible => REFRESH_VISIBLE_AGE_MILLISECONDS,
        }
    }
}

fn is_within(since_milliseconds: Option<&u64>, span_milliseconds: u64, now_milliseconds: u64) -> bool {
    since_milliseconds.is_some_and(|since| now_milliseconds.saturating_sub(*since) < span_milliseconds)
}

/// True once, when the deadline has been reached.
fn take_elapsed(deadline_milliseconds: &mut Option<u64>, now_milliseconds: u64) -> bool {
    deadline_milliseconds
        .take_if(|deadline| *deadline <= now_milliseconds)
        .is_some()
}

#[derive(Debug, Default)]
pub struct EntryRefreshScheduler {
    queued_media: Vec<(u32, RefreshPriority)>,
    refreshed_at_milliseconds: HashMap<u32, u64>,
    failed_at_milliseconds: HashMap<u32, u64>,
    requested_media_ids: HashSet<u32>,
    opened_window_ends_at: Option<u64>,
    dwell_ends_at: Option<u64>,
    is_flush_due: bool,
}

impl EntryRefreshScheduler {
    pub fn request_refresh(&mut self, media_id: u32, priority: RefreshPriority, now_milliseconds: u64) {
        let is_fresh = is_within(
            self.refreshed_at_milliseconds.get(&media_id),
            priority.fresh_age_milliseconds(),
            now_milliseconds,
        );
        let is_cooling_off = is_within(
            self.failed_at_milliseconds.get(&media_id),
            REFRESH_FAILURE_COOL_OFF_MILLISECONDS,
            now_milliseconds,
        );
        if is_fresh || is_cooling_off || self.requested_media_ids.contains(&media_id) {
            return;
        }
        match self.queued_media.iter_mut().find(|(id, _)| *id == media_id) {
            Some((_, queued_priority)) => *queued_priority = priority.min(*queued_priority),
            None => self.queued_media.push((media_id, priority)),
        }
        match priority {
            RefreshPriority::Opened => {
                self.opened_window_ends_at
                    .get_or_insert(now_milliseconds + REFRESH_OPENED_WINDOW_MILLISECONDS);
            }
            RefreshPriority::Visible => self.start_dwell(now_milliseconds),
        }
    }

    /// A card left the view before it was asked for. An opened entry stays queued.
    pub fn withdraw_visible(&mut self, media_id: u32) {
        self.queued_media
            .retain(|&queued| queued != (media_id, RefreshPriority::Visible));
    }

    pub fn report_scroll_movement(&mut self, now_milliseconds: u64) {
        let has_opened_waiting = self
            .queued_media
            .iter()
            .any(|&(_, priority)| priority == RefreshPriority::Opened);
        if has_opened_waiting {
            return;
        }
        self.is_flush_due = false;
        self.dwell_ends_at = None;
        if !self.queued_media.is_empty() {
            self.start_dwell(now_milliseconds);
        }
    }

    /// `None` means only a new event can make a batch due.
    #[must_use]
    pub fn next_wake_at(&self) -> Option<u64> {
        self.opened_window_ends_at.into_iter().chain(self.dwell_ends_at).min()
    }

    /// Opened entries first, then the ones in view, up to the cap. One request runs at a time.
    pub fn take_due_batch(&mut self, now_milliseconds: u64) -> Option<Vec<u32>> {
        let is_window_over = take_elapsed(&mut self.opened_window_ends_at, now_milliseconds);
        let is_dwell_over = take_elapsed(&mut self.dwell_ends_at, now_milliseconds);
        self.is_flush_due |= is_window_over || is_dwell_over;
        if !self.is_flush_due || !self.requested_media_ids.is_empty() {
            return None;
        }
        self.queued_media.sort_by_key(|&(_, priority)| priority);
        let batch_size = self.queued_media.len().min(REFRESH_BATCH_IDS_MAX);
        let media_ids: Vec<u32> = self
            .queued_media
            .drain(..batch_size)
            .map(|(media_id, _)| media_id)
            .collect();
        self.is_flush_due = !self.queued_media.is_empty();
        self.requested_media_ids = media_ids.iter().copied().collect();
        (!media_ids.is_empty()).then_some(media_ids)
    }

    /// The answer to the last batch. A failure keeps the cached data and is only logged.
    pub fn finish_batch(&mut self, outcome: Result<(), &str>, now_milliseconds: u64, log_channel: &LogChannel) {
        let stamps = match outcome {
            Ok(()) => &mut self.refreshed_at_milliseconds,
            Err(reason) => {
                log_channel.write_log(LogLevel::Warning, REFRESH_FAILED_LOG_CODE, reason);
                &mut self.failed_at_milliseconds
            }
        };
        stamps.extend(
            self.requested_media_ids
                .drain()
                .map(|media_id| (media_id, now_milliseconds)),
        );
    }

    pub fn stop(&mut self) {
        self.queued_media.clear();
        self.opened_window_ends_at = None;
        self.dwell_ends_at = None;
    }

    fn start_dwell(&mut self, now_milliseconds: u64) {
        self.dwell_ends_at
            .get_or_insert(now_milliseconds + REFRESH_VISIBLE_DWELL_MILLISECONDS);
    }
}
