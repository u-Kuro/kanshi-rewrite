use super::affinity_kind::AffinityKind;
use super::encoder_contents::{ContentGroup, ContentGroupName, ContentItem, list_row_contents};
use super::encoder_test_support::{
    FixedTastes, HIGH_TASTE, LOW_TASTE, MAXIMUM_SCORE, NEUTRAL_TASTE, entries_of, tastes,
};
use super::feature_media::FeatureMedia;
use super::feature_media_test_support::{base_media, row_of};
use super::pair_entries::PairEntries;

fn listed(
    media: &FeatureMedia,
    name: ContentGroupName,
    entries: &PairEntries<'_>,
    values: &FixedTastes,
) -> Vec<(String, AffinityKind, f64)> {
    let group = ContentGroup { name, entries, values };
    list_row_contents(&[group], &row_of(media), MAXIMUM_SCORE)
        .into_iter()
        .map(|ContentItem { key, kind, value, .. }| (key.to_owned(), kind, value))
        .collect()
}

fn item(key: &str, kind: AffinityKind, value: f64) -> (String, AffinityKind, f64) {
    (key.to_owned(), kind, value)
}

#[test]
fn a_high_item_is_a_favourite_only_with_a_liked_title_and_a_low_one_is_disliked() {
    let media = base_media();
    let genres = entries_of(&["Action", "Drama"], None);
    let of = |values: FixedTastes| listed(&media, ContentGroupName::Genres, &genres, &values);
    let values = tastes(&[HIGH_TASTE, LOW_TASTE], &[], &[1.0, 0.0]);
    assert_eq!(
        of(values),
        [
            item("Action", AffinityKind::Favorite, 8.0),
            item("Drama", AffinityKind::Disliked, -8.0),
        ]
    );
    let values = tastes(&[HIGH_TASTE, NEUTRAL_TASTE], &[], &[0.0, 0.0]);
    assert_eq!(of(values), [item("Action", AffinityKind::Other, 8.0)]);
}

#[test]
fn a_tag_is_read_in_its_band_and_an_unseen_one_is_left_out() {
    let media = base_media();
    let values = tastes(&[HIGH_TASTE, HIGH_TASTE], &[LOW_TASTE, LOW_TASTE], &[1.0, 1.0]);
    // The title ranks Mecha 90 and Space 47, against medians of 50 and 60.
    let tags = entries_of(&["Mecha", "Space"], Some(&[50, 60]));
    assert_eq!(
        listed(&media, ContentGroupName::Tags, &tags, &values),
        [
            item("Mecha", AffinityKind::Favorite, 8.0),
            item("Space", AffinityKind::Disliked, -8.0),
        ]
    );
    let unseen = entries_of(&["Idol"], None);
    assert_eq!(listed(&media, ContentGroupName::Tags, &unseen, &values), []);
}

#[test]
fn a_single_value_feature_lists_its_value_and_nothing_without_one() {
    let media = base_media();
    let formats = entries_of(&["TV"], None);
    let values = tastes(&[HIGH_TASTE], &[], &[1.0]);
    assert_eq!(
        listed(&media, ContentGroupName::Formats, &formats, &values),
        [item("TV", AffinityKind::Favorite, 8.0)]
    );
    let formatless = FeatureMedia { format: None, ..media };
    assert_eq!(listed(&formatless, ContentGroupName::Formats, &formats, &values), []);
}
