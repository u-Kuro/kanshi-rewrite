//! Line 1 of every exchange container.
use std::collections::BTreeMap;
use std::num::NonZeroU32;

use serde::{Deserialize, Deserializer, Serialize};

use super::{BoundedNumber, NonEmptyText, ReleaseLabel, ReleaseNumber};

const FIRST_FORMAT_VERSION: u8 = 1;
const NEWEST_FORMAT_VERSION: u8 = 1;

/// A container format version this build reads.
pub type SupportedFormatVersion = BoundedNumber<FIRST_FORMAT_VERSION, NEWEST_FORMAT_VERSION>;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ContainerKind {
    InitialData,
    Backup,
}

/// Loose: reads even an unknown or newer container, so a refusal can name the release that wrote it.
#[derive(Debug, Deserialize)]
pub struct ContainerHeader {
    pub kind: String,
    pub format_version: NonZeroU32,
    pub written_by_release_number: ReleaseNumber,
}

/// Strict: only supported kinds and format versions pass.
#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct ContainerManifestLine {
    pub kind: ContainerKind,
    pub format_version: SupportedFormatVersion,
    pub release_label: ReleaseLabel,
    pub written_by_release_number: ReleaseNumber,
    pub record_counts: BTreeMap<NonEmptyText, u64>,
    /// May be left out, but is never null.
    #[serde(
        default,
        deserialize_with = "present_number",
        skip_serializing_if = "Option::is_none"
    )]
    pub query_revision: Option<u64>,
}

fn present_number<'de, Source: Deserializer<'de>>(source: Source) -> Result<Option<u64>, Source::Error> {
    u64::deserialize(source).map(Some)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::contract_fixture;

    #[test]
    fn reads_the_shared_manifests() {
        let initial_data: ContainerManifestLine =
            serde_json::from_str(contract_fixture!("container_manifest_initial_data.json")).unwrap();
        let backup: ContainerManifestLine =
            serde_json::from_str(contract_fixture!("container_manifest_backup.json")).unwrap();
        assert_eq!(initial_data.kind, ContainerKind::InitialData);
        assert_eq!(initial_data.query_revision, Some(1));
        assert_eq!(backup.kind, ContainerKind::Backup);
        assert_eq!(backup.query_revision, None);
    }

    #[test]
    fn refuses_a_newer_format_but_reads_its_header() {
        let newer = contract_fixture!("container_manifest_newer_format.json");
        assert!(serde_json::from_str::<ContainerManifestLine>(newer).is_err());
        let header: ContainerHeader = serde_json::from_str(newer).unwrap();
        assert_eq!(header.format_version.get(), 2);
    }
}
