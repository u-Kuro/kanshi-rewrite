//! The text of `diagnostics.log` (D32). Pure: the platform reads the old text, adds an entry and
//! replaces the file atomically.
mod diagnostics_log;
mod secret_redaction;

pub use diagnostics_log::{DIAGNOSTICS_LOG_FILE_NAME, DIAGNOSTICS_SWITCH_FILE_NAME, add_diagnostics_entry};

#[cfg(test)]
mod diagnostics_tests;
