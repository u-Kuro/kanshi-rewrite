//! Every tag's description, kept as one copy (the web `tag_collection.ts`). The caller reads the
//! stored copy, fetches when due and writes the answer, so no database lock is held over the request.
use std::collections::BTreeMap;

use serde::Deserialize;
use serde_json::Map;

use crate::kernel::anilist_request::{
    PipelineRequest, QueryDocument, QueryDocumentError, RequestPipeline, VariantLabel, read_query_document,
};

const TAG_COLLECTION_REQUEST_KIND: &str = "tag_collection";
/// Thirty days: tag descriptions rarely change (`refresh_policy.md`, `tag_collection_age`).
pub(super) const TAG_COLLECTION_AGE_MILLISECONDS: u64 = 2_592_000_000;
/// One day: how soon a shown tag that the copy does not know may ask again.
pub(super) const UNKNOWN_TAG_RETRY_MILLISECONDS: u64 = 86_400_000;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TagCollection {
    pub fetched_at: u64,
    /// By tag name. A tag without a description has an empty one.
    pub descriptions: BTreeMap<String, String>,
}

#[derive(Deserialize)]
struct TagAnswer {
    #[serde(rename = "MediaTagCollection")]
    tags: Vec<AnsweredTag>,
}

#[derive(Deserialize)]
struct AnsweredTag {
    name: String,
    description: Option<String>,
}

/// # Errors
/// Only for a malformed committed document, which the tests rule out.
pub fn tag_collection_query() -> Result<QueryDocument, QueryDocumentError> {
    read_query_document(
        include_str!("../../../../../contracts/anilist/tag_collection.graphql"),
        &[VariantLabel::CurrentNames],
    )
}

fn is_tag_collection_due(stored: Option<&TagCollection>, shown_tag_names: &[&str], now_milliseconds: u64) -> bool {
    let Some(stored) = stored else {
        return true;
    };
    let age_milliseconds = now_milliseconds.saturating_sub(stored.fetched_at);
    age_milliseconds >= TAG_COLLECTION_AGE_MILLISECONDS
        || (age_milliseconds >= UNKNOWN_TAG_RETRY_MILLISECONDS
            && shown_tag_names
                .iter()
                .any(|tag_name| !stored.descriptions.contains_key(*tag_name)))
}

/// The copy to store, or `None` when the stored one stays: it is not due, or `AniList` gave no
/// usable list.
#[must_use]
pub fn fetch_due_tag_collection(
    pipeline: &RequestPipeline,
    document: &QueryDocument,
    stored: Option<&TagCollection>,
    shown_tag_names: &[&str],
    now_milliseconds: u64,
) -> Option<TagCollection> {
    if !is_tag_collection_due(stored, shown_tag_names, now_milliseconds) {
        return None;
    }
    let answer = pipeline
        .send_request(&PipelineRequest {
            request_kind: TAG_COLLECTION_REQUEST_KIND,
            variant_ladder: &document.variant_ladder,
            query_variables: &Map::new(),
            access_token: None,
            manifest_endpoint_url: None,
        })
        .ok()?;
    let answered: TagAnswer = serde_json::from_str(answer.data.get()).ok()?;
    if answered.tags.is_empty() {
        return None;
    }
    let descriptions = answered
        .tags
        .into_iter()
        .map(|tag| (tag.name, tag.description.unwrap_or_default()))
        .collect();
    Some(TagCollection {
        fetched_at: now_milliseconds,
        descriptions,
    })
}
