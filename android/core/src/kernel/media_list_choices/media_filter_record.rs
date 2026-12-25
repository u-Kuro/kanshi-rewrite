//! Every filter of the media list as one record. The default record changes nothing.
use serde::{Deserialize, Serialize};

use super::filter_condition::{NumberCondition, SetCondition, SwitchCondition, TextCondition};

wire_enum!(StudioRole { AnyCredited = "any_credited", MainOnly = "main_only" });

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct MediaFilterRecord {
    pub title: TextCondition,
    #[serde(rename = "type")]
    pub media_type: SetCondition,
    pub format: SetCondition,
    pub release_status: SetCondition,
    pub country_of_origin: SetCondition,
    pub season: SetCondition,
    pub relative_seasons: SetCondition,
    pub source: SetCondition,
    pub genres: SetCondition,
    pub tags: SetCondition,
    pub tag_categories: SetCondition,
    pub studios: SetCondition,
    pub studio_role: StudioRole,
    pub relation_types: SetCondition,
    pub user_status: SetCondition,
    pub shown_list: SetCondition,
    pub episodes: NumberCondition,
    pub chapters: NumberCondition,
    pub volumes: NumberCondition,
    pub duration: NumberCondition,
    pub weighted_score: NumberCondition,
    pub popularity: NumberCondition,
    pub trending: NumberCondition,
    pub favourites: NumberCondition,
    pub season_year: NumberCondition,
    pub start_year: NumberCondition,
    pub end_year: NumberCondition,
    pub genre_count: NumberCondition,
    pub tag_count: NumberCondition,
    pub relation_count: NumberCondition,
    pub tag_rank: NumberCondition,
    pub user_score: NumberCondition,
    pub licensed: SwitchCondition,
    pub has_trailer: SwitchCondition,
    pub unseen_prequel: SwitchCondition,
    pub next_sequel: SwitchCondition,
    pub anime_adapted: SwitchCondition,
    pub unseen_progress: SwitchCondition,
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use super::*;
    use crate::kernel::media_list_choices::{SortDirection, SortKey};

    fn web_choices() -> Value {
        serde_json::from_str(include_str!(
            "../../../../../contracts/media_list_choices/fixtures/web_media_list_choices.json"
        ))
        .unwrap()
    }

    fn assert_reads_back<Stored: Serialize + for<'text> Deserialize<'text>>(stored: &Value) {
        let read: Stored = serde_json::from_value(stored.clone()).unwrap();
        assert_eq!(serde_json::to_value(read).unwrap(), *stored);
    }

    #[test]
    fn the_default_record_and_the_sorts_are_those_of_the_web() {
        let choices = web_choices();
        let written = serde_json::to_value(MediaFilterRecord::default()).unwrap();
        assert_eq!(written, choices["default_filters"]);
        let sort_keys = choices["sort_keys"].as_array().unwrap();
        assert_eq!(sort_keys.len(), 10);
        sort_keys.iter().for_each(assert_reads_back::<SortKey>);
        let sort_directions = choices["sort_directions"].as_array().unwrap();
        sort_directions.iter().for_each(assert_reads_back::<SortDirection>);
    }

    #[test]
    fn reads_chosen_values_and_refuses_what_the_web_refuses() {
        let defaults = web_choices()["default_filters"].clone();
        let changed = |field: &str, condition: Value| {
            let mut record = defaults.clone();
            record[field] = condition;
            serde_json::from_value::<MediaFilterRecord>(record)
        };
        let range = |lower_edge: u32, upper_edge: u32| {
            json!({ "condition_kind": "number_range", "include_missing": true,
                "range": { "lower_edge": lower_edge, "upper_edge": upper_edge, "mode": "outside", "is_exclusive": false } })
        };
        assert!(changed("episodes", range(1, 12)).is_ok());
        assert!(changed("episodes", range(12, 1)).is_err());
        assert!(
            changed(
                "episodes",
                json!({ "condition_kind": "number_range", "include_missing": true })
            )
            .is_err()
        );
        assert!(changed("licensed", json!({ "condition_kind": "set", "state": "yes" })).is_err());
        assert!(changed("unknown_filter", json!(null)).is_err());
        let genres =
            |value: &str| json!({ "condition_kind": "set", "action": "exclude", "mode": "all", "values": [value] });
        assert!(changed("genres", genres("Action")).is_ok());
        assert!(changed("genres", genres("")).is_err());
    }
}
