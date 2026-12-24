//! Reads one number of the first media in an answer. `None` when the answer names no usable one.
use serde_json::Value;

use super::media_entry::MediaId;
use super::media_object_adapter_constants::{ID_FIELD, UPDATED_AT_FIELD, WHOLE_MEDIA_OBJECT_FIELD};
use super::media_page_adapter::PAGE_FIELD;

fn first_media_number(answered_data: &Value, field_name: &str) -> Option<u32> {
    let number = answered_data
        .get(PAGE_FIELD)?
        .get(WHOLE_MEDIA_OBJECT_FIELD)?
        .get(0)?
        .get(field_name)?
        .as_u64()?;
    u32::try_from(number).ok()
}

/// For `highest_media_id.graphql`.
pub(super) fn read_highest_media_id(answered_data: &Value) -> Option<MediaId> {
    first_media_number(answered_data, ID_FIELD).and_then(MediaId::new)
}

/// For `latest_change.graphql`: seconds since the Unix epoch.
pub(super) fn read_latest_change_time(answered_data: &Value) -> Option<u32> {
    first_media_number(answered_data, UPDATED_AT_FIELD)
}
