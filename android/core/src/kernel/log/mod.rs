//! One channel for the whole core. Code logs through the channel and never learns where entries go.
mod log_channel;

pub use log_channel::{LogChannel, LogLevel, LogSink};

#[cfg(test)]
mod log_channel_tests;
