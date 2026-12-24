//! The same rules as the web estimate (`progress_estimate.ts`), in whole milliseconds.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ProgressSnapshot {
    pub now_milliseconds: u64,
    pub started_at_milliseconds: u64,
    pub total_units: Option<u32>,
    pub completed_units: u32,
    pub paused_milliseconds_total: u64,
    pub pause_ends_at_milliseconds: u64,
}

/// `None` while the total is unknown or nothing has been measured yet.
#[must_use]
pub fn estimate_remaining_milliseconds(snapshot: &ProgressSnapshot) -> Option<u64> {
    let total_units = snapshot.total_units?;
    let pending_pause_milliseconds = snapshot
        .pause_ends_at_milliseconds
        .saturating_sub(snapshot.now_milliseconds);
    let remaining_units = total_units.saturating_sub(snapshot.completed_units);
    if remaining_units == 0 {
        return Some(pending_pause_milliseconds);
    }
    let paused_so_far_milliseconds = snapshot
        .paused_milliseconds_total
        .saturating_sub(pending_pause_milliseconds);
    let active_elapsed_milliseconds = snapshot
        .now_milliseconds
        .saturating_sub(snapshot.started_at_milliseconds)
        .saturating_sub(paused_so_far_milliseconds);
    if snapshot.completed_units == 0 || active_elapsed_milliseconds == 0 {
        return None;
    }
    let working_milliseconds = (u128::from(active_elapsed_milliseconds) * u128::from(remaining_units))
        .div_ceil(u128::from(snapshot.completed_units));
    Some(
        u64::try_from(working_milliseconds)
            .unwrap_or(u64::MAX)
            .saturating_add(pending_pause_milliseconds),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    const STARTED_AT: u64 = 1_000;
    const NOW: u64 = 11_000;

    fn estimate(total_units: Option<u32>, completed_units: u32, paused_total: u64, pause_ends_at: u64) -> Option<u64> {
        estimate_remaining_milliseconds(&ProgressSnapshot {
            now_milliseconds: NOW,
            started_at_milliseconds: STARTED_AT,
            total_units,
            completed_units,
            paused_milliseconds_total: paused_total,
            pause_ends_at_milliseconds: pause_ends_at,
        })
    }

    #[test]
    fn estimates_from_the_active_time() {
        assert_eq!(estimate(Some(10), 5, 0, 0), Some(10_000));
        assert_eq!(estimate(Some(10), 3, 0, 0), Some(23_334));
        assert_eq!(estimate(Some(10), 3, 6_000, 13_000), Some(16_000));
        assert_eq!(estimate(Some(3), 10, 4_000, 15_000), Some(4_000));
    }

    #[test]
    fn has_no_estimate_without_a_measure() {
        assert_eq!(estimate(None, 5, 0, 0), None);
        assert_eq!(estimate(Some(10), 0, 0, 0), None);
        assert_eq!(estimate(Some(10), 5, 10_000, 0), None);
    }
}
