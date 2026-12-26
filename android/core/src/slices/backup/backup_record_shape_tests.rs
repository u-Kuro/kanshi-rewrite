//! The record shapes of the web backup.
use serde::Serialize;
use serde::de::DeserializeOwned;
use serde_json::{Value, json};

use crate::slices::algorithm_filter::{AlgorithmFeature, AlgorithmFilterRecord};
use crate::slices::categories::CategoryRecord;
use crate::slices::custom_dislikes::CustomDislikeRecord;
use crate::slices::settings::SettingEntry;

fn rewritten<Record: DeserializeOwned + Serialize>(written: &Value) -> Option<Value> {
    let record: Record = serde_json::from_value(written.clone()).ok()?;
    serde_json::to_value(record).ok()
}

type Rewrite = fn(&Value) -> Option<Value>;

#[test]
fn a_web_record_is_read_and_written_back_unchanged_and_a_wrong_one_is_refused() {
    let category = |name: &str| {
        json!({ "category_id": "c1", "name": name, "position": 0, "hidden_media_ids": [3, 7],
            "hidden_media_mode": "hide_hidden" })
    };
    let dislike = |condition: Value| json!({ "field_name": "licensed", "strength": "mild", "condition": condition });
    let setting = |name: &str, value: Value| json!({ "entry_name": name, "value": value });
    let feature = json!({ "feature_name": AlgorithmFeature::WIRE_NAMES[0], "is_excluded": false, "included_values": [], "excluded_values": [] });
    let cases: [(Rewrite, Value, bool); 10] = [
        (rewritten::<CategoryRecord>, category("Anime"), true),
        (rewritten::<CategoryRecord>, category("  "), false),
        (
            rewritten::<CustomDislikeRecord>,
            dislike(json!({ "condition_kind": "switch", "state": "yes" })),
            true,
        ),
        (
            rewritten::<CustomDislikeRecord>,
            dislike(json!({ "condition_kind": "number", "range": null })),
            false,
        ),
        (rewritten::<AlgorithmFilterRecord>, feature, true),
        (
            rewritten::<AlgorithmFilterRecord>,
            json!({ "feature_name": "unknown" }),
            false,
        ),
        (rewritten::<SettingEntry>, setting("color_scheme", json!("dark")), true),
        (rewritten::<SettingEntry>, setting("auto_update", json!(false)), true),
        (rewritten::<SettingEntry>, setting("auto_export", json!("yes")), false),
        (rewritten::<SettingEntry>, setting("unknown", json!(true)), false),
    ];
    for (rewrite, written, is_accepted) in cases {
        assert_eq!(rewrite(&written), is_accepted.then(|| written.clone()), "{written}");
    }
}
