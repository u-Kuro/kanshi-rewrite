use std::sync::{Arc, Mutex};

use super::{LogChannel, LogLevel, LogSink};
use crate::kernel::locking::lock_ignoring_poison;

#[derive(Default)]
struct RecordingSink {
    received: Mutex<Vec<(LogLevel, String, String)>>,
}

impl LogSink for RecordingSink {
    fn write_log(&self, level: LogLevel, code: &str, message: &str) {
        lock_ignoring_poison(&self.received).push((level, code.to_owned(), message.to_owned()));
        assert_ne!(level, LogLevel::Error, "a sink that panics");
    }
}

#[test]
fn entries_reach_the_installed_sink_only_and_a_panicking_sink_is_contained() {
    let channel = LogChannel::default();
    let sink = Arc::new(RecordingSink::default());
    channel.write_log(LogLevel::Info, "before", "no sink yet");
    channel.install_sink(Some(sink.clone()));
    channel.write_log(LogLevel::Info, "kept", "first");
    channel.write_log(LogLevel::Error, "kept", "second");
    channel.install_sink(None);
    channel.write_log(LogLevel::Info, "after", "sink removed");
    let messages: Vec<String> = lock_ignoring_poison(&sink.received)
        .iter()
        .map(|entry| entry.2.clone())
        .collect();
    assert_eq!(messages, ["first", "second"]);
}
