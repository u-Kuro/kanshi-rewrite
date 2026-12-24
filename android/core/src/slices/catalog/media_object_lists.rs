//! The lists of one media object. A bad element is left out; the others stay.
use serde_json::Value;

use super::media_entry::{MediaRelation, MediaStudio, MediaTag};
use super::media_object_adapter_constants::{EDGES_FIELD, ID_FIELD, NAME_FIELD, NODE_FIELD};
use super::media_raw_reading::{UnrecognizedValue, list_or_empty, parsed, read_enum, read_field};
use crate::kernel::anilist_enums::MediaRelationType;
use crate::kernel::contracts::NonEmptyText;

fn edge_list(raw_connection: Option<&Value>) -> &[Value] {
    list_or_empty(raw_connection.and_then(|connection| connection.get(EDGES_FIELD)))
}

pub(super) fn read_genres(raw_genres: Option<&Value>) -> Vec<NonEmptyText> {
    list_or_empty(raw_genres).iter().filter_map(parsed).collect()
}

pub(super) fn read_tags(raw_tags: Option<&Value>) -> Vec<MediaTag> {
    list_or_empty(raw_tags)
        .iter()
        .filter_map(|raw_tag| {
            Some(MediaTag {
                name: read_field(Some(raw_tag), NAME_FIELD)?,
                rank: read_field(Some(raw_tag), "rank")?,
                category: read_field(Some(raw_tag), "category")?,
            })
        })
        .collect()
}

pub(super) fn read_studios(raw_studios: Option<&Value>) -> Vec<MediaStudio> {
    edge_list(raw_studios)
        .iter()
        .filter_map(|raw_edge| {
            let raw_studio = raw_edge.get(NODE_FIELD);
            Some(MediaStudio {
                name: read_field(raw_studio, NAME_FIELD)?,
                is_main: read_field(Some(raw_edge), "isMain")?,
                is_animation_studio: read_field(raw_studio, "isAnimationStudio")?,
            })
        })
        .collect()
}

pub(super) fn read_relations(
    raw_relations: Option<&Value>,
    unrecognized_values: &mut Vec<UnrecognizedValue>,
) -> Vec<MediaRelation> {
    edge_list(raw_relations)
        .iter()
        .filter_map(|raw_edge| {
            // The id comes first, so only a kept relation reports an unrecognized type.
            let related_media_id = read_field(raw_edge.get(NODE_FIELD), ID_FIELD)?;
            let relation_type = read_enum(
                raw_edge,
                "relationType",
                MediaRelationType::Unrecognized,
                unrecognized_values,
            )?;
            Some(MediaRelation {
                relation_type,
                related_media_id,
            })
        })
        .collect()
}
