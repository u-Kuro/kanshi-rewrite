//! One title as a row, as `feature_row.ts`, and the affinity keys of a row, as `cluster_keys.ts`.
use std::fmt;

use super::feature_media::FeatureMedia;
use super::math::cluster_keys::{NumberCluster, cluster_keys};
use super::math::numeric_array_math::count_as_number;
use crate::kernel::contracts::{CountryCode, NonEmptyText, PercentScore};
use crate::kernel::storage::StoredName;
use crate::slices::algorithm_filter::AlgorithmFeature;
use crate::slices::catalog::MediaId;

/// The number columns, in the order a row, its clusterings and the model index by.
pub const NUMBER_COLUMNS: [AlgorithmFeature; 13] = [
    AlgorithmFeature::WeightedScore,
    AlgorithmFeature::Popularity,
    AlgorithmFeature::FavouritesRate,
    AlgorithmFeature::Episodes,
    AlgorithmFeature::Chapters,
    AlgorithmFeature::Volumes,
    AlgorithmFeature::Duration,
    AlgorithmFeature::TagsCount,
    AlgorithmFeature::GenresCount,
    AlgorithmFeature::StudiosMainCount,
    AlgorithmFeature::StudiosCreditedCount,
    AlgorithmFeature::RelationsCount,
    AlgorithmFeature::SeasonYear,
];

/// The fields with one value per title.
pub const CATEGORICAL_COLUMNS: [AlgorithmFeature; 6] = [
    AlgorithmFeature::MediaType,
    AlgorithmFeature::Format,
    AlgorithmFeature::Season,
    AlgorithmFeature::Country,
    AlgorithmFeature::ReleaseStatus,
    AlgorithmFeature::Origin,
];

/// Every multi-value field that gets an affinity.
pub const MULTI_VALUE_COLUMNS: [AlgorithmFeature; 5] = [
    AlgorithmFeature::Genres,
    AlgorithmFeature::Tags,
    AlgorithmFeature::Relations,
    AlgorithmFeature::StudiosMain,
    AlgorithmFeature::StudiosCredited,
];

/// A 0 in these columns is a real value; in every other number column 0 means that nothing is known.
const ZERO_IS_REAL_NUMBER_COLUMNS: [AlgorithmFeature; 2] =
    [AlgorithmFeature::FavouritesRate, AlgorithmFeature::RelationsCount];

/// The popularity group of a row without a media type.
const MEDIA_GROUP_NONE: &str = "None";

#[derive(Debug, Clone)]
pub struct FeatureRow<'media> {
    pub media_id: MediaId,
    /// NaN means unknown.
    pub numbers: [f64; NUMBER_COLUMNS.len()],
    pub categories: [Option<&'media str>; CATEGORICAL_COLUMNS.len()],
    pub multi_values: [Vec<&'media str>; MULTI_VALUE_COLUMNS.len()],
    /// The tag ranks, in the order of the tags multi value.
    pub tag_weights: Vec<u8>,
    /// How many relation edges each relation type has, in the order of the relations multi value.
    pub relation_weights: Vec<u32>,
}

/// An affinity item of a row: a category or a multi value, or the position of a number's cluster.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub enum AffinityKey<'media> {
    Text(&'media str),
    Cluster(u32),
}

impl fmt::Display for AffinityKey<'_> {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Text(text) => formatter.write_str(text),
            Self::Cluster(position) => write!(formatter, "{position}"),
        }
    }
}

/// Each name once, where it first stood, with the value `merge` leaves of all its entries.
fn merged_by_name<'media, Value: Copy>(
    entries: impl Iterator<Item = (&'media str, Value)>,
    merge: impl Fn(Value, Value) -> Value,
) -> (Vec<&'media str>, Vec<Value>) {
    let mut names: Vec<&str> = Vec::new();
    let mut values: Vec<Value> = Vec::new();
    for (name, value) in entries {
        if let Some(position) = names.iter().position(|known| *known == name) {
            values[position] = merge(values[position], value);
        } else {
            names.push(name);
            values.push(value);
        }
    }
    (names, values)
}

fn number_or_unknown(value: Option<impl Into<f64>>) -> f64 {
    value.map_or(f64::NAN, Into::into)
}

fn favourites_rate_of(favourites: Option<u32>, popularity: Option<u32>) -> f64 {
    match (favourites, popularity) {
        (Some(favourites), Some(popularity)) if popularity > 0 => f64::from(favourites) / f64::from(popularity),
        _ => f64::NAN,
    }
}

#[must_use]
pub fn build_feature_row(media: &FeatureMedia, decimal_season_year: f64) -> FeatureRow<'_> {
    let (relations, relation_weights) = merged_by_name(
        media
            .relation_types
            .iter()
            .map(|relation| (relation.wire_name(), 1_u32)),
        u32::saturating_add,
    );
    let (tags, tag_weights) = merged_by_name(
        media.tags.iter().map(|tag| (tag.name.as_str(), tag.rank.get())),
        |_, later| later,
    );
    let (studios, main_flags) = merged_by_name(
        media
            .studios
            .iter()
            .map(|studio| (studio.name.as_str(), studio.is_main)),
        |_, later| later,
    );
    let studios_with_role = |is_main: bool| -> Vec<&str> {
        studios
            .iter()
            .zip(&main_flags)
            .filter(|(_, main_flag)| **main_flag == is_main)
            .map(|(name, _)| *name)
            .collect()
    };
    let studios_main = studios_with_role(true);
    let studios_credited = studios_with_role(false);
    // In the order of NUMBER_COLUMNS.
    let mut numbers = [
        number_or_unknown(media.weighted_score.map(PercentScore::get)),
        number_or_unknown(media.popularity),
        favourites_rate_of(media.favourites, media.popularity),
        number_or_unknown(media.episodes),
        number_or_unknown(media.chapters),
        number_or_unknown(media.volumes),
        number_or_unknown(media.duration.map(std::num::NonZeroU32::get)),
        count_as_number(media.tags.len()),
        count_as_number(media.genres.len()),
        count_as_number(studios_main.len()),
        count_as_number(studios_credited.len()),
        count_as_number(media.relation_types.len()),
        decimal_season_year,
    ];
    for (number, column) in numbers.iter_mut().zip(NUMBER_COLUMNS) {
        if *number == 0.0 && !ZERO_IS_REAL_NUMBER_COLUMNS.contains(&column) {
            *number = f64::NAN;
        }
    }

    FeatureRow {
        media_id: media.media_id,
        numbers,
        // In the order of CATEGORICAL_COLUMNS.
        categories: [
            Some(media.media_type.wire_name()),
            media.format.map(StoredName::wire_name),
            media.season.map(StoredName::wire_name),
            media.country.as_ref().map(CountryCode::as_str),
            media.release_status.map(StoredName::wire_name),
            media.source.map(StoredName::wire_name),
        ],
        // In the order of MULTI_VALUE_COLUMNS.
        multi_values: [
            media.genres.iter().map(NonEmptyText::as_str).collect(),
            tags,
            relations,
            studios_main,
            studios_credited,
        ],
        tag_weights,
        relation_weights,
    }
}

/// The items a title has per affinity base, in base order (none when unknown): the one definition used to count
/// and to score.
#[must_use]
pub fn row_keys<'media>(row: &FeatureRow<'media>, clusters: &[NumberCluster]) -> Vec<Vec<AffinityKey<'media>>> {
    let categories = row
        .categories
        .iter()
        .map(|category| category.map(AffinityKey::Text).into_iter().collect());
    let multi_values = row
        .multi_values
        .iter()
        .map(|values| values.iter().copied().map(AffinityKey::Text).collect());
    let positions = cluster_keys(clusters, |column_index| {
        row.numbers.get(column_index).copied().unwrap_or(f64::NAN)
    });
    let numbers = positions
        .into_iter()
        .map(|position| position.map(AffinityKey::Cluster).into_iter().collect());
    categories.chain(multi_values).chain(numbers).collect()
}

/// The group of a title for popularity positions: its media type.
#[must_use]
pub fn media_group<'media>(row: &FeatureRow<'media>) -> &'media str {
    row.categories[0].unwrap_or(MEDIA_GROUP_NONE)
}
