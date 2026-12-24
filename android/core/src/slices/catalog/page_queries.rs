//! The three documents a catalog build or update sends.
use crate::kernel::anilist_request::{QueryDocument, QueryDocumentError, VariantLabel, read_query_document};

macro_rules! contract_document {
    ($file_name:literal) => {
        include_str!(concat!("../../../../../contracts/anilist/", $file_name))
    };
}

/// Tried in order: current names, previous names as aliases, essential fields only (architecture.md 17.2).
const MEDIA_PAGE_VARIANT_LABELS: &[VariantLabel] = &[
    VariantLabel::CurrentNames,
    VariantLabel::PreviousNames,
    VariantLabel::Essential,
];
/// For the one-number queries, which ask only for fields that never had another name.
const CURRENT_NAMES_ONLY: &[VariantLabel] = &[VariantLabel::CurrentNames];

/// # Errors
/// Only for a malformed committed document, which the tests rule out.
pub fn media_page_query() -> Result<QueryDocument, QueryDocumentError> {
    read_query_document(contract_document!("media_page.graphql"), MEDIA_PAGE_VARIANT_LABELS)
}

/// Asks for the highest id of one media type.
///
/// # Errors
/// As [`media_page_query`].
pub fn highest_media_id_query() -> Result<QueryDocument, QueryDocumentError> {
    read_query_document(contract_document!("highest_media_id.graphql"), CURRENT_NAMES_ONLY)
}

/// Asks for the newest change among all media, the sync mark of a build or an update.
///
/// # Errors
/// As [`media_page_query`].
pub fn latest_change_query() -> Result<QueryDocument, QueryDocumentError> {
    read_query_document(contract_document!("latest_change.graphql"), CURRENT_NAMES_ONLY)
}

/// The documents one fetch run sends.
pub struct MediaFetchDocuments {
    pub media_page: QueryDocument,
    pub highest_media_id: QueryDocument,
    pub latest_change: QueryDocument,
}

impl MediaFetchDocuments {
    /// # Errors
    /// As [`media_page_query`].
    pub fn read() -> Result<Self, QueryDocumentError> {
        Ok(Self {
            media_page: media_page_query()?,
            highest_media_id: highest_media_id_query()?,
            latest_change: latest_change_query()?,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_committed_documents() {
        assert!(media_page_query().is_ok());
        assert!(highest_media_id_query().is_ok());
        assert!(latest_change_query().is_ok());
    }
}
