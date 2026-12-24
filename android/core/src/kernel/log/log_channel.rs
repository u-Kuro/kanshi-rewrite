use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::{Arc, Mutex};

use serde::{Deserialize, Serialize};

use crate::kernel::locking::lock_ignoring_poison;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum LogLevel {
    Debug,
    Info,
    Warning,
    Error,
}

/// The callback the platform installs while diagnostics mode is on.
pub trait LogSink: Send + Sync {
    fn write_log(&self, level: LogLevel, code: &str, message: &str);
}

/// With no sink installed a call does nothing, and a sink that panics never breaks the code that logged.
#[derive(Default)]
pub struct LogChannel {
    installed_sink: Mutex<Option<Arc<dyn LogSink>>>,
}

impl LogChannel {
    /// `None` removes the installed sink.
    pub fn install_sink(&self, sink: Option<Arc<dyn LogSink>>) {
        *lock_ignoring_poison(&self.installed_sink) = sink;
    }

    pub fn write_log(&self, level: LogLevel, code: &str, message: &str) {
        // Cloned so the lock is not held while the sink runs.
        let Some(sink) = lock_ignoring_poison(&self.installed_sink).clone() else {
            return;
        };
        // A broken sink has no safer place to be reported to.
        drop(catch_unwind(AssertUnwindSafe(|| sink.write_log(level, code, message))));
    }
}
