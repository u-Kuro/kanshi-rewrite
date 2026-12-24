//! Diagnostics for Kotlin, which does the file work: these calls only name the files and shape the
//! log text.
use kanshi_core::kernel::log::LogLevel;
use kanshi_core::slices::diagnostics;

#[derive(Debug, Clone, Copy, uniffi::Enum)]
pub enum DiagnosticsLevel {
    Debug,
    Info,
    Warning,
    Error,
}

impl From<DiagnosticsLevel> for LogLevel {
    fn from(level: DiagnosticsLevel) -> Self {
        match level {
            DiagnosticsLevel::Debug => Self::Debug,
            DiagnosticsLevel::Info => Self::Info,
            DiagnosticsLevel::Warning => Self::Warning,
            DiagnosticsLevel::Error => Self::Error,
        }
    }
}

#[derive(Debug, uniffi::Record)]
pub struct DiagnosticsFileNames {
    pub log_file_name: String,
    pub switch_file_name: String,
}

#[uniffi::export]
#[must_use]
pub fn diagnostics_file_names() -> DiagnosticsFileNames {
    DiagnosticsFileNames {
        log_file_name: diagnostics::DIAGNOSTICS_LOG_FILE_NAME.to_owned(),
        switch_file_name: diagnostics::DIAGNOSTICS_SWITCH_FILE_NAME.to_owned(),
    }
}

/// The new log text: the old one with this entry added.
#[uniffi::export]
#[must_use]
pub fn add_diagnostics_entry(
    old_log_text: String,
    level: DiagnosticsLevel,
    code: String,
    message: String,
    now_ms: u64,
) -> String {
    diagnostics::add_diagnostics_entry(&old_log_text, level.into(), &code, &message, now_ms)
}
