//! Shapes exchanged with the web app or downloaded as files (architecture.md section 5).
mod checked_values;
mod container_manifest;
mod version_manifest;

pub(crate) use checked_values::unreadable_column;
pub use checked_values::{
    BoundedNumber, ContractViolation, CountryCode, HttpsUrl, NonEmptyList, NonEmptyText, PERCENT_SCALE_MAXIMUM,
    PercentScore, ReleaseLabel, ReleaseNumber, Sha256Hex,
};
pub use container_manifest::{ContainerHeader, ContainerKind, ContainerManifestLine, SupportedFormatVersion};
pub use version_manifest::{AndroidRelease, VersionManifest, VersionManifestFields};
