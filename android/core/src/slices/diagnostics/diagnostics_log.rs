//! One JSON entry per line, newest first.
use serde::{Deserialize, Serialize};

use super::secret_redaction::redact_secrets;
use crate::kernel::log::LogLevel;

pub const DIAGNOSTICS_LOG_FILE_NAME: &str = "diagnostics.log";
/// Diagnostics mode is on exactly while this file is in the export folder.
pub const DIAGNOSTICS_SWITCH_FILE_NAME: &str = "diagnostics.on";
pub(super) const MAXIMUM_LOG_BYTES: usize = 256 * 1024;
pub(super) const MAXIMUM_FIELD_CHARS: usize = 2_000;

#[derive(Serialize, Deserialize)]
pub(super) struct DiagnosticsEntry {
    pub(super) last_seen_ms: u64,
    pub(super) repeat_count: u32,
    pub(super) level: LogLevel,
    pub(super) code: String,
    pub(super) message: String,
}

impl DiagnosticsEntry {
    fn is_repeat_of(&self, other: &Self) -> bool {
        self.level == other.level && self.code == other.code && self.message == other.message
    }
}

/// Redacted before it is cut, so a cut never leaves a piece of a secret that is too short to notice.
fn clean_field(text: &str) -> String {
    redact_secrets(text).chars().take(MAXIMUM_FIELD_CHARS).collect()
}

/// The new log text. A repeat moves to the top with a higher count; the oldest entries fall off the cap.
/// Unreadable lines of the old text are dropped.
#[must_use]
pub fn add_diagnostics_entry(old_log_text: &str, level: LogLevel, code: &str, message: &str, now_ms: u64) -> String {
    let mut newest = DiagnosticsEntry {
        last_seen_ms: now_ms,
        repeat_count: 1,
        level,
        code: clean_field(code),
        message: clean_field(message),
    };
    let mut older_entries = Vec::new();
    for entry in old_log_text
        .lines()
        .filter_map(|line| serde_json::from_str::<DiagnosticsEntry>(line).ok())
    {
        if entry.is_repeat_of(&newest) {
            newest.repeat_count = newest.repeat_count.saturating_add(entry.repeat_count);
        } else {
            older_entries.push(entry);
        }
    }
    let mut new_log_text = String::new();
    for entry in std::iter::once(newest).chain(older_entries) {
        let Ok(line) = serde_json::to_string(&entry) else {
            continue;
        };
        if new_log_text.len() + line.len() + 1 > MAXIMUM_LOG_BYTES {
            break;
        }
        new_log_text.push_str(&line);
        new_log_text.push('\n');
    }
    new_log_text
}
