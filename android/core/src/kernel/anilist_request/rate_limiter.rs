//! One limiter for the whole process, so every thread waits out the same block (U21).
use std::num::NonZeroU32;
use std::sync::{Arc, LazyLock, Mutex};

use super::pipeline_constants::{
    FALLBACK_RATE_LIMIT_WAIT_MILLISECONDS, HEADER_RATE_LIMIT_LIMIT, HEADER_RATE_LIMIT_REMAINING,
    HEADER_RATE_LIMIT_RESET, HEADER_RETRY_AFTER, HTTP_STATUS_TOO_MANY_REQUESTS, INITIAL_REQUESTS_PER_MINUTE,
    MAXIMUM_RESET_WAIT_MILLISECONDS, MILLISECONDS_PER_MINUTE, MILLISECONDS_PER_SECOND,
};
use super::transport::{Cancelled, Clock, TransportResponse};
use crate::kernel::locking::lock_ignoring_poison;

static PROCESS_WIDE_LIMITER: LazyLock<Arc<RateLimiter>> = LazyLock::new(Arc::default);

struct LimiterState {
    requests_per_minute: NonZeroU32,
    last_sent_at_milliseconds: Option<u64>,
    blocked_until_milliseconds: u64,
}

impl Default for LimiterState {
    fn default() -> Self {
        Self {
            requests_per_minute: INITIAL_REQUESTS_PER_MINUTE,
            last_sent_at_milliseconds: None,
            blocked_until_milliseconds: 0,
        }
    }
}

impl LimiterState {
    fn wait_milliseconds(&self, now_milliseconds: u64) -> u64 {
        let spacing_milliseconds = MILLISECONDS_PER_MINUTE.div_ceil(u64::from(self.requests_per_minute.get()));
        let spacing_wait = self.last_sent_at_milliseconds.map_or(0, |last_sent| {
            last_sent
                .saturating_add(spacing_milliseconds)
                .saturating_sub(now_milliseconds)
        });
        spacing_wait.max(self.blocked_until_milliseconds.saturating_sub(now_milliseconds))
    }
}

#[derive(Default)]
pub struct RateLimiter {
    /// Held through a whole wait, so callers are served one by one.
    turn_lock: Mutex<()>,
    /// Held only to read or change the numbers, so an answer can be noted while a caller sleeps.
    state_lock: Mutex<LimiterState>,
}

impl RateLimiter {
    /// The limiter every pipeline of the app shares.
    #[must_use]
    pub fn process_wide() -> Arc<Self> {
        Arc::clone(&PROCESS_WIDE_LIMITER)
    }

    /// Returns when the caller may send one request. Loops because a blocking answer may arrive during a sleep.
    pub(super) fn wait_for_turn(&self, clock: &dyn Clock) -> Result<(), Cancelled> {
        let _turn = lock_ignoring_poison(&self.turn_lock);
        loop {
            let wait_milliseconds = {
                let mut state = lock_ignoring_poison(&self.state_lock);
                let now_milliseconds = clock.now_milliseconds();
                let wait_milliseconds = state.wait_milliseconds(now_milliseconds);
                if wait_milliseconds == 0 {
                    state.last_sent_at_milliseconds = Some(now_milliseconds);
                    return Ok(());
                }
                wait_milliseconds
            };
            clock.sleep_milliseconds(wait_milliseconds)?;
        }
    }

    /// Call for every answer, whatever its status.
    pub(super) fn note_response(&self, response: &TransportResponse, now_milliseconds: u64) {
        let mut state = lock_ignoring_poison(&self.state_lock);
        let advertised_limit = read_integer_header(response, HEADER_RATE_LIMIT_LIMIT)
            .and_then(|limit| u32::try_from(limit).ok())
            .and_then(NonZeroU32::new);
        if let Some(requests_per_minute) = advertised_limit {
            state.requests_per_minute = requests_per_minute;
        }
        let is_blocking = response.status == HTTP_STATUS_TOO_MANY_REQUESTS
            || read_integer_header(response, HEADER_RATE_LIMIT_REMAINING) == Some(0);
        if is_blocking {
            let blocked_until = now_milliseconds.saturating_add(block_milliseconds(response, now_milliseconds));
            state.blocked_until_milliseconds = state.blocked_until_milliseconds.max(blocked_until);
        }
    }
}

/// Digits only: a sign or a space makes the header unusable.
fn read_integer_header(response: &TransportResponse, header_name: &str) -> Option<u64> {
    let header_text = response.header(header_name)?;
    header_text
        .bytes()
        .all(|byte| byte.is_ascii_digit())
        .then(|| header_text.parse().ok())
        .flatten()
}

fn block_milliseconds(response: &TransportResponse, now_milliseconds: u64) -> u64 {
    let retry_after_wait = read_integer_header(response, HEADER_RETRY_AFTER)
        .map(|seconds| seconds.saturating_mul(MILLISECONDS_PER_SECOND));
    // A reset time that is not in the future cannot be right while blocked (wrong device clock).
    let reset_wait = read_integer_header(response, HEADER_RATE_LIMIT_RESET)
        .map(|seconds| {
            seconds
                .saturating_mul(MILLISECONDS_PER_SECOND)
                .saturating_sub(now_milliseconds)
                .min(MAXIMUM_RESET_WAIT_MILLISECONDS)
        })
        .filter(|wait| *wait > 0);
    retry_after_wait
        .into_iter()
        .chain(reset_wait)
        .max()
        .unwrap_or(FALLBACK_RATE_LIMIT_WAIT_MILLISECONDS)
}
