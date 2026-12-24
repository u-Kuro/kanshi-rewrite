use std::collections::BTreeMap;

use super::ContainerError;
use crate::kernel::contracts::ContainerManifestLine;

/// The records of each kind that the manifest still expects.
pub(super) struct RecordTally(BTreeMap<String, u64>);

impl RecordTally {
    pub(super) fn new(manifest: &ContainerManifestLine) -> Self {
        let expected = manifest.record_counts.iter();
        Self(
            expected
                .map(|(kind, count)| (kind.as_str().to_owned(), *count))
                .collect(),
        )
    }

    pub(super) fn register(&mut self, record_kind: &str) -> Result<(), ContainerError> {
        match self.0.get_mut(record_kind) {
            Some(remaining) if *remaining > 0 => {
                *remaining -= 1;
                Ok(())
            }
            _ => Err(count_mismatch(record_kind)),
        }
    }

    pub(super) fn require_complete(&self) -> Result<(), ContainerError> {
        match self.0.iter().find(|(_, remaining)| **remaining > 0) {
            Some((record_kind, _)) => Err(count_mismatch(record_kind)),
            None => Ok(()),
        }
    }
}

fn count_mismatch(record_kind: &str) -> ContainerError {
    ContainerError::CountMismatch {
        record_kind: record_kind.to_owned(),
    }
}
