//! The release asset that tells installed apps what is current.
use serde::Deserialize;

use super::{
    ContractViolation, HttpsUrl, NonEmptyList, ReleaseLabel, ReleaseNumber, Sha256Hex, SupportedFormatVersion,
};

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct AndroidRelease {
    pub apk_url: HttpsUrl,
    pub apk_sha256: Sha256Hex,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct VersionManifestFields {
    pub release_label: ReleaseLabel,
    pub release_number: ReleaseNumber,
    pub minimum_release_number: ReleaseNumber,
    pub initial_data_format_version: SupportedFormatVersion,
    /// Full file addresses, tried from first to last.
    pub web_initial_data_urls: NonEmptyList<HttpsUrl>,
    pub android_initial_data_urls: NonEmptyList<HttpsUrl>,
    pub android: AndroidRelease,
}

/// Manifest fields that also agree with each other.
#[derive(Debug, Deserialize)]
#[serde(try_from = "VersionManifestFields")]
pub struct VersionManifest(VersionManifestFields);

impl VersionManifest {
    #[must_use]
    pub fn fields(&self) -> &VersionManifestFields {
        &self.0
    }
}

impl TryFrom<VersionManifestFields> for VersionManifest {
    type Error = ContractViolation;

    fn try_from(fields: VersionManifestFields) -> Result<Self, Self::Error> {
        if fields.minimum_release_number > fields.release_number {
            return Err(ContractViolation(
                "minimum_release_number must not be above release_number",
            ));
        }
        Ok(Self(fields))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::contract_fixture;

    #[test]
    fn reads_the_shared_manifest() {
        let manifest: VersionManifest = serde_json::from_str(contract_fixture!("version_manifest.json")).unwrap();
        assert_eq!(manifest.fields().web_initial_data_urls.as_slice().len(), 2);
    }

    #[test]
    fn refuses_a_minimum_above_the_release() {
        let mut raw: serde_json::Value = serde_json::from_str(contract_fixture!("version_manifest.json")).unwrap();
        raw["minimum_release_number"] = serde_json::json!(u64::MAX);
        assert!(serde_json::from_value::<VersionManifest>(raw).is_err());
    }
}
