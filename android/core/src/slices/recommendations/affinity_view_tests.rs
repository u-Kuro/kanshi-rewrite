use std::collections::BTreeMap;

use super::affinity_kind::AffinityKind;
use super::affinity_ranking::AffinityEntry;
use super::affinity_view::{BarStanding, bars_of};
use super::encoder_contents::ContentGroupName;
use super::recommendation_store::StoredRanking;
use crate::kernel::storage::StoredName;

const RANKED_TAG_RANK: u8 = 60;

fn entry(item_key: &str, affinity_value: f64, contributes: bool) -> AffinityEntry {
    AffinityEntry {
        item_key: item_key.to_owned(),
        affinity_value,
        kind: AffinityKind::Favorite,
        contributes,
    }
}

#[test]
fn unfed_values_list_last_by_tag_rank_then_name_and_leave_the_shares_alone() {
    let ranking = StoredRanking {
        group_name: ContentGroupName::Tags.wire_name().to_owned(),
        entries: vec![
            entry("Unfed strongest", 0.9, false),
            entry("Fed", 0.5, true),
            entry("Tag 10", 0.4, false),
            entry("Tag 2", 0.3, false),
            entry("Ranked", 0.2, false),
        ],
    };
    let tag_ranks = BTreeMap::from([("Ranked".to_owned(), RANKED_TAG_RANK)]);
    let bars = bars_of(ranking, &tag_ranks).bars;
    let names: Vec<&str> = bars.iter().map(|bar| bar.item_name.as_str()).collect();
    assert_eq!(names, ["Fed", "Ranked", "Tag 2", "Tag 10", "Unfed strongest"]);
    assert_eq!(
        bars[0].standing,
        BarStanding::Fed {
            affinity_value: 0.5,
            kind: AffinityKind::Favorite,
            bar_share: 1.0,
        }
    );
    let tag_rank = Some(RANKED_TAG_RANK);
    assert_eq!(bars[1].standing, BarStanding::Unfed { tag_rank });
}
