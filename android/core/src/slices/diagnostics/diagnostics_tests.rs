use super::add_diagnostics_entry;
use super::diagnostics_log::{DiagnosticsEntry, MAXIMUM_FIELD_CHARS, MAXIMUM_LOG_BYTES};
use super::secret_redaction::redact_secrets;
use crate::kernel::log::LogLevel;

const CODE: &str = "airing_refresh_failed";

fn add(log_text: &str, message: &str, now_ms: u64) -> String {
    add_diagnostics_entry(log_text, LogLevel::Error, CODE, message, now_ms)
}

fn entries(log_text: &str) -> Vec<DiagnosticsEntry> {
    log_text
        .lines()
        .map(|line| serde_json::from_str(line).unwrap())
        .collect()
}

#[test]
fn secrets_are_redacted() {
    let opaque = "a1".repeat(30);
    for (given, expected) in [
        ("Authorization: Bearer abc.def", "Authorization: Bearer [redacted]"),
        ("sent Bearer abc", "sent Bearer [redacted]"),
        (
            r#"{"access_token":"abc","id":1}"#,
            r#"{"access_token":"[redacted]","id":1}"#,
        ),
        ("?refresh_token=abc&page=2", "?refresh_token=[redacted]&page=2"),
        ("password = p@ss!w0rd end", "password = [redacted] end"),
        ("client_secret:abc", "client_secret:[redacted]"),
        ("got eyJhbGciOiJSUzI1NiJ9.e30.sig", "got [redacted]"),
        (opaque.as_str(), "[redacted]"),
        (
            "Invalid token for media 10: expired",
            "Invalid token for media 10: expired",
        ),
    ] {
        assert_eq!(redact_secrets(given), expected, "{given}");
    }
    assert!(!add("", "token=abc123", 1).contains("abc123"));
}

#[test]
fn a_repeat_is_counted_and_moves_to_the_top() {
    let log_text = add(&add(&add("", "first", 1), "second", 2), "first", 3);
    let summaries: Vec<(String, u32, u64)> = entries(&log_text)
        .into_iter()
        .map(|entry| (entry.message, entry.repeat_count, entry.last_seen_ms))
        .collect();
    assert_eq!(summaries, [("first".to_owned(), 2, 3), ("second".to_owned(), 1, 2)]);
}

#[test]
fn the_cap_drops_the_oldest_entries() {
    let filler = "word ".repeat(MAXIMUM_FIELD_CHARS);
    let mut log_text = add("not an entry\n", "oldest", 0);
    for number in 1..200 {
        log_text = add(&log_text, &format!("{number} {filler}"), number);
    }
    assert!(log_text.len() <= MAXIMUM_LOG_BYTES);
    let kept = entries(&log_text);
    assert_eq!(kept[0].last_seen_ms, 199);
    assert_eq!(kept[0].message.chars().count(), MAXIMUM_FIELD_CHARS);
    assert!(kept.iter().all(|entry| entry.message != "oldest"));
}
