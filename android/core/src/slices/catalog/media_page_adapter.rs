//! One page of an `AniList` answer: its adapted media and what had to be left out.
use serde_json::Value;

use super::media_entry::MediaId;
use super::media_object_adapter::{AdaptedMedia, adapt_media_object};
use super::media_object_adapter_constants::WHOLE_MEDIA_OBJECT_FIELD;
use super::media_raw_reading::UnrecognizedValue;

pub(super) const PAGE_FIELD: &str = "Page";
const PAGE_INFO_FIELD: &str = "pageInfo";
const HAS_NEXT_PAGE_FIELD: &str = "hasNextPage";
const FIRST_SKIPPED_MEDIA_ID_LIMIT: usize = 3;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UnrecognizedValueCount {
    pub value: UnrecognizedValue,
    pub count: u32,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct MediaPageReport {
    pub null_entry_count: u32,
    pub invalid_entry_count: u32,
    pub first_invalid_media_ids: Vec<MediaId>,
    pub unrecognized_value_counts: Vec<UnrecognizedValueCount>,
}

impl MediaPageReport {
    fn keep_skipped_id(&mut self, media_id: MediaId) {
        if self.first_invalid_media_ids.len() < FIRST_SKIPPED_MEDIA_ID_LIMIT {
            self.first_invalid_media_ids.push(media_id);
        }
    }

    fn count_value(&mut self, value: &UnrecognizedValue, count: u32) {
        match self
            .unrecognized_value_counts
            .iter_mut()
            .find(|known| known.value == *value)
        {
            Some(known) => known.count += count,
            None => self.unrecognized_value_counts.push(UnrecognizedValueCount {
                value: value.clone(),
                count,
            }),
        }
    }

    pub fn merge(&mut self, later: &Self) {
        self.null_entry_count += later.null_entry_count;
        self.invalid_entry_count += later.invalid_entry_count;
        for &media_id in &later.first_invalid_media_ids {
            self.keep_skipped_id(media_id);
        }
        for known in &later.unrecognized_value_counts {
            self.count_value(&known.value, known.count);
        }
    }
}

#[derive(Debug, Default)]
pub struct MediaPage {
    pub has_next_page: bool,
    pub raw_entry_count: usize,
    /// The ids of every entry that had one, kept or skipped.
    pub received_media_ids: Vec<MediaId>,
    pub entries: Vec<AdaptedMedia>,
    pub report: MediaPageReport,
}

/// # Errors
/// Names the field that makes the page unusable.
pub fn adapt_media_page(answered_data: &Value) -> Result<MediaPage, &'static str> {
    let raw_page = answered_data
        .get(PAGE_FIELD)
        .filter(|page| page.is_object())
        .ok_or(PAGE_FIELD)?;
    let has_next_page = raw_page
        .get(PAGE_INFO_FIELD)
        .and_then(|page_info| page_info.get(HAS_NEXT_PAGE_FIELD))
        .and_then(Value::as_bool)
        .ok_or(HAS_NEXT_PAGE_FIELD)?;
    let raw_entries = raw_page
        .get(WHOLE_MEDIA_OBJECT_FIELD)
        .and_then(Value::as_array)
        .ok_or(WHOLE_MEDIA_OBJECT_FIELD)?;
    let mut page = MediaPage {
        has_next_page,
        raw_entry_count: raw_entries.len(),
        ..MediaPage::default()
    };
    for raw_entry in raw_entries {
        if raw_entry.is_null() {
            page.report.null_entry_count += 1;
            continue;
        }
        match adapt_media_object(raw_entry) {
            Ok(adapted) => {
                page.received_media_ids.push(adapted.entry.media_id);
                for value in &adapted.unrecognized_values {
                    page.report.count_value(value, 1);
                }
                page.entries.push(adapted);
            }
            Err(skipped) => {
                page.report.invalid_entry_count += 1;
                if let Some(media_id) = skipped.media_id {
                    page.received_media_ids.push(media_id);
                    page.report.keep_skipped_id(media_id);
                }
            }
        }
    }
    Ok(page)
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn numbers(media_ids: &[MediaId]) -> Vec<u32> {
        media_ids.iter().map(|media_id| media_id.get()).collect()
    }

    #[test]
    fn reports_the_shared_mixed_page() {
        let data = serde_json::from_str(include_str!(
            "../../../../../contracts/anilist/fixtures/media_page_mixed.handwritten.json"
        ))
        .unwrap();
        let mut page = adapt_media_page(&data).unwrap();
        assert!(page.has_next_page);
        assert_eq!((page.raw_entry_count, page.entries.len()), (9, 3));
        assert_eq!(numbers(&page.received_media_ids), [1, 2, 3, 4, 5, 6, 7]);
        assert_eq!((page.report.null_entry_count, page.report.invalid_entry_count), (1, 5));
        assert_eq!(numbers(&page.report.first_invalid_media_ids), [2, 5, 6]);
        let later = page.report.clone();
        page.report.merge(&later);
        assert_eq!(numbers(&page.report.first_invalid_media_ids), [2, 5, 6]);
        let counts: Vec<_> = page
            .report
            .unrecognized_value_counts
            .iter()
            .map(|known| (known.value.raw_text.as_str(), known.count))
            .collect();
        assert_eq!(counts, [("TELEPATHY", 4)]);
    }

    #[test]
    fn names_what_makes_a_page_unusable() {
        let failed = |data| adapt_media_page(&data).err();
        assert_eq!(failed(json!({ "Page": null })), Some("Page"));
        assert_eq!(failed(json!({ "Page": {} })), Some("hasNextPage"));
        assert_eq!(
            failed(json!({ "Page": { "pageInfo": { "hasNextPage": false } } })),
            Some("media")
        );
    }
}
