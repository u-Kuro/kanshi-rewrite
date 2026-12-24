//! Minutes are not capped and there are no hours.
const MILLISECONDS_PER_SECOND: u64 = 1_000;
const SECONDS_PER_MINUTE: u64 = 60;

#[must_use]
pub fn format_remaining_duration(remaining_milliseconds: u64) -> String {
    let whole_seconds = remaining_milliseconds.div_ceil(MILLISECONDS_PER_SECOND);
    let whole_minutes = whole_seconds / SECONDS_PER_MINUTE;
    let seconds_part = format!("{}s", whole_seconds % SECONDS_PER_MINUTE);
    if whole_minutes == 0 {
        seconds_part
    } else {
        format!("{whole_minutes}m {seconds_part}")
    }
}

/// The message alone while no estimate exists.
#[must_use]
pub fn format_progress_text(message: &str, estimated_remaining_milliseconds: Option<u64>) -> String {
    estimated_remaining_milliseconds.map_or_else(
        || message.to_owned(),
        |remaining| format!("{message}: {}", format_remaining_duration(remaining)),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_like_the_web() {
        let cases = [
            (0, "0s"),
            (1, "1s"),
            (59_000, "59s"),
            (60_000, "1m 0s"),
            (119_001, "2m 0s"),
            (6_059_000, "100m 59s"),
        ];
        for (milliseconds, expected_text) in cases {
            assert_eq!(format_remaining_duration(milliseconds), expected_text);
        }
        let message = "Updating catalog";
        assert_eq!(
            format_progress_text(message, Some(6_059_000)),
            "Updating catalog: 100m 59s"
        );
        assert_eq!(format_progress_text(message, None), message);
    }
}
