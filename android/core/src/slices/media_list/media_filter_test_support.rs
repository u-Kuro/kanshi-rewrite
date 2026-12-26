//! A scratch store of media and the filter values of the web tests.
use std::num::NonZeroU16;

use rusqlite::{Connection, params_from_iter};
use serde_json::{Value, json};

use super::{
    MediaFilterContext, RelationAiringRow, media_filter_condition, reference_season_index, select_category_page,
};
use crate::kernel::contracts::{BoundedNumber, NonEmptyText};
use crate::kernel::media_list_choices::MediaFilterRecord;
use crate::slices::catalog::{MEDIA_ENTRY_TABLE, store_media};
use crate::slices::categories::{CategoryName, CategoryRecord, HiddenMediaMode};
use crate::slices::custom_dislikes::CustomDislikeRecord;
use crate::slices::recommendations::RECOMMENDATION_ENTRY_TABLE;
use crate::slices::user_list::{MediaListStatus, UserListEntry, UserListState, replace_user_list};
use crate::test_support::{ScratchDirectory, open_scratch_store};

/// April 2026, the first month of the spring 2026 season, as in the web tests.
pub(super) const REFERENCE_CLOCK_YEAR: u16 = 2026;
const REFERENCE_CLOCK_MONTH: u8 = 4;

pub(super) fn season_index_of_month(month: u8) -> u32 {
    let year = NonZeroU16::new(REFERENCE_CLOCK_YEAR).unwrap();
    reference_season_index(year, BoundedNumber::try_from(month).unwrap())
}

fn reference_context(airing_rows: &[RelationAiringRow], now_seconds: i64) -> MediaFilterContext {
    let season_index = season_index_of_month(REFERENCE_CLOCK_MONTH);
    MediaFilterContext::new(season_index, airing_rows, now_seconds)
}

/// One media with its optional details record and list entry.
pub(super) struct Subject {
    media_id: u32,
    entry: Value,
    details: Option<Value>,
    listing: Option<(MediaListStatus, u8)>,
    progress: u32,
    progress_volumes: u32,
}

fn merge(mut target: Value, changes: Value) -> Value {
    if let (Some(fields), Value::Object(changes)) = (target.as_object_mut(), changes) {
        fields.extend(changes);
    }
    target
}

/// A media of which nothing optional is known, with `changes` on top.
pub(super) fn subject(media_id: u32, changes: Value) -> Subject {
    let unknown_date = json!({ "year": null, "month": null, "day": null });
    let base = json!({
        "media_id": media_id, "updated_at": 0, "type": "ANIME",
        "title": { "romaji": null, "english": null, "native": null },
        "format": null, "release_status": null, "source": null, "weighted_score": null,
        "popularity": 0, "favourites": 0, "trending": 0, "id_mal": null, "is_licensed": null,
        "country_of_origin": null, "start_date": unknown_date, "end_date": unknown_date,
        "season": null, "season_year": null, "episodes": null, "previous_aired_episode": null, "chapters": null, "volumes": null,
        "genres": [], "tags": [], "studios": [], "relations": [],
        "cover_image": "https://fixture.example/cover.jpg",
    });
    Subject {
        media_id,
        entry: merge(base, changes),
        details: None,
        listing: None,
        progress: 0,
        progress_volumes: 0,
    }
}

impl Subject {
    pub(super) fn with_details(mut self, duration: Option<u32>, has_trailer: bool) -> Self {
        let trailer = has_trailer.then(|| json!({ "trailer_id": "abc", "site": "youtube", "thumbnail": null }));
        self.details = Some(json!({
            "media_id": self.media_id, "description": null, "banner_image": null,
            "duration": duration, "trailer": trailer,
        }));
        self
    }

    pub(super) fn on_list(mut self, status: MediaListStatus, score: u8) -> Self {
        self.listing = Some((status, score));
        self
    }

    /// How far the listed media was watched or read.
    pub(super) fn reached(mut self, progress: u32, progress_volumes: u32) -> Self {
        self.progress = progress;
        self.progress_volumes = progress_volumes;
        self
    }
}

/// The cases of `make_anime_and_manga`: anime 1 has episodes and a duration, manga 2 has chapters and volumes.
pub(super) fn anime_and_manga(count: u32) -> Vec<Subject> {
    vec![
        subject(1, json!({ "episodes": count })).with_details(Some(count), false),
        subject(2, json!({ "type": "MANGA", "chapters": count, "volumes": count })),
    ]
}

pub(super) fn category() -> CategoryRecord {
    CategoryRecord {
        category_id: NonEmptyText::try_from("fixture".to_owned()).unwrap(),
        name: CategoryName::new("Fixture").unwrap(),
        position: 0,
        hidden_media_ids: std::collections::BTreeSet::new(),
        hidden_media_mode: HiddenMediaMode::default(),
        media_filters: None,
        sort_choice: None,
    }
}

pub(super) const LIBRARY_USERNAME: &str = "fixture";

pub(super) struct Library {
    connection: Connection,
    context: MediaFilterContext,
}

impl Library {
    pub(super) fn new(scratch: &ScratchDirectory, subjects: Vec<Subject>) -> Self {
        let mut connection = open_scratch_store(scratch);
        let mut entries = Vec::new();
        let mut details = Vec::new();
        let mut listed = Vec::new();
        for subject in subjects {
            let entry: crate::slices::catalog::MediaEntry = serde_json::from_value(subject.entry).unwrap();
            if let Some((list_status, score)) = subject.listing {
                listed.push(UserListEntry {
                    media_id: entry.media_id,
                    list_status,
                    score: BoundedNumber::try_from(score).unwrap(),
                    progress: subject.progress,
                    progress_volumes: subject.progress_volumes,
                });
            }
            entries.push(entry);
            details.extend(subject.details.map(|record| serde_json::from_value(record).unwrap()));
        }
        store_media(&mut connection, &entries, &details);
        let state = UserListState {
            username: NonEmptyText::try_from(LIBRARY_USERNAME.to_owned()).unwrap(),
            user_updated_at: 0,
        };
        replace_user_list(&mut connection, &state, &listed).unwrap();
        Self {
            connection,
            context: reference_context(&[], 0),
        }
    }

    pub(super) fn into_connection(self) -> Connection {
        self.connection
    }

    pub(super) fn with_airing_rows(mut self, airing_rows: &[RelationAiringRow], now_seconds: i64) -> Self {
        self.context = reference_context(airing_rows, now_seconds);
        self
    }

    fn passing_ids(&self, filters: &MediaFilterRecord) -> Vec<u32> {
        let condition = media_filter_condition(filters, &self.context, true);
        let query = format!(
            "SELECT e.media_id FROM {MEDIA_ENTRY_TABLE} AS e WHERE {} ORDER BY e.media_id",
            condition.text
        );
        let mut statement = self.connection.prepare(&query).unwrap();
        let rows = statement
            .query_map(params_from_iter(condition.parameters), |row| row.get(0))
            .unwrap();
        rows.collect::<rusqlite::Result<_>>().unwrap()
    }

    /// The ids of one page and the count of the whole category.
    pub(super) fn category_page(
        &mut self,
        category: &CategoryRecord,
        dislikes: &[CustomDislikeRecord],
        page_index: u32,
    ) -> (Vec<u32>, u32) {
        self.searched_page(category, dislikes, "", page_index)
    }

    pub(super) fn searched_page(
        &mut self,
        category: &CategoryRecord,
        dislikes: &[CustomDislikeRecord],
        searched_text: &str,
        page_index: u32,
    ) -> (Vec<u32>, u32) {
        let page = select_category_page(
            &mut self.connection,
            category,
            dislikes,
            &self.context,
            searched_text,
            page_index,
        )
        .unwrap();
        let media_ids = page.media_ids.into_iter().map(std::num::NonZeroU32::get).collect();
        (media_ids, page.listed_count)
    }

    pub(super) fn category_ids(&mut self, category: &CategoryRecord, dislikes: &[CustomDislikeRecord]) -> Vec<u32> {
        self.category_page(category, dislikes, 0).0
    }

    pub(super) fn insert_score(&self, media_id: u32, predicted_score: f64, adjusted_score: f64) {
        let insert = format!("INSERT INTO {RECOMMENDATION_ENTRY_TABLE} VALUES (?1, ?2, ?3, ?4)");
        let values = rusqlite::params![media_id, predicted_score, adjusted_score, "not_recommended"];
        self.connection.execute(&insert, values).unwrap();
    }

    fn filters_with(changes: &Value) -> MediaFilterRecord {
        let defaults = serde_json::to_value(MediaFilterRecord::default()).unwrap();
        serde_json::from_value(merge(defaults, changes.clone())).unwrap()
    }

    pub(super) fn check_with_dislikes(&mut self, dislikes: &[CustomDislikeRecord], cases: &[(&str, Value, &[u32])]) {
        for (name, changes, expected_ids) in cases {
            let mut record = category();
            record.media_filters = Some(Box::new(Self::filters_with(changes)));
            assert_eq!(self.category_ids(&record, dislikes), *expected_ids, "{name}");
        }
    }

    pub(super) fn passing_count(&self, changes: &Value) -> usize {
        self.passing_ids(&Self::filters_with(changes)).len()
    }

    /// Each case is a name, the filters that differ from the default ones and the media that pass.
    pub(super) fn check(&self, cases: &[(&str, Value, &[u32])]) {
        for (name, changes, expected_ids) in cases {
            assert_eq!(self.passing_ids(&Self::filters_with(changes)), *expected_ids, "{name}");
        }
    }
}

pub(super) fn include(values: &[&str]) -> Value {
    set_choice("include", "any", values)
}

pub(super) fn include_all(values: &[&str]) -> Value {
    set_choice("include", "all", values)
}

pub(super) fn exclude(values: &[&str]) -> Value {
    set_choice("exclude", "any", values)
}

fn set_choice(action: &str, mode: &str, values: &[&str]) -> Value {
    json!({ "condition_kind": "set", "action": action, "mode": mode, "values": values })
}

pub(super) fn inside(lower_edge: u32, upper_edge: u32) -> Value {
    range_choice("inside", lower_edge, upper_edge)
}

pub(super) fn outside(lower_edge: u32, upper_edge: u32) -> Value {
    range_choice("outside", lower_edge, upper_edge)
}

fn range_choice(mode: &str, lower_edge: u32, upper_edge: u32) -> Value {
    json!({ "condition_kind": "number_range", "include_missing": false,
        "range": { "lower_edge": lower_edge, "upper_edge": upper_edge, "mode": mode, "is_exclusive": false } })
}

pub(super) fn exclusive(mut span_choice: Value) -> Value {
    span_choice["range"]["is_exclusive"] = Value::Bool(true);
    span_choice
}

pub(super) fn bound(mode: &str, edge: u32) -> Value {
    json!({ "condition_kind": "number_range", "include_missing": false,
        "range": { "edge": edge, "mode": mode } })
}

pub(super) fn or_missing(mut number_choice: Value) -> Value {
    number_choice["include_missing"] = Value::Bool(true);
    number_choice
}

pub(super) fn switch(state: &str) -> Value {
    json!({ "condition_kind": "switch", "state": state })
}
