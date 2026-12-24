//! The estimated time shown while a long run works: "{message}: 100m 59s".
mod progress_estimate;
mod progress_formatter;

pub use progress_estimate::{ProgressSnapshot, estimate_remaining_milliseconds};
pub use progress_formatter::{format_progress_text, format_remaining_duration};
