//! The gzip NDJSON exchange container (architecture.md section 9): a manifest line, then one record per line.
mod container_error;
mod container_reader;
mod container_writer;
mod record_tally;

#[cfg(test)]
mod container_tests;

pub use container_error::ContainerError;
pub use container_reader::ContainerReader;
pub use container_writer::{RecordWriter, write_container_file};
