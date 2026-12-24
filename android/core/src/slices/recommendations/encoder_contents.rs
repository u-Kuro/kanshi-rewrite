//! The favourite, other and disliked items of a title, as `encoder_contents.ts`.
use super::affinity_base::AffinityBase;
use super::affinity_kind::{AffinityKind, measure_taste};
use super::encoder_items::{band_of_item, weights_of_base};
use super::feature_row::{AffinityKey, CATEGORICAL_COLUMNS, FeatureRow, MULTI_VALUE_COLUMNS};
use super::item_values::{Band, ItemValues};
use super::pair_entries::PairEntries;
use crate::kernel::storage::stored_enum;
use crate::slices::algorithm_filter::AlgorithmFeature;

stored_enum!(ContentGroupName {
    Genres = "genres",
    Tags = "tags",
    Studios = "studios",
    MediaTypes = "media_types",
    Formats = "formats",
    Seasons = "seasons",
    Countries = "countries",
    ReleaseStatuses = "release_statuses",
    Sources = "sources",
});

impl ContentGroupName {
    /// The feature whose items the group lists (studios: the main ones only).
    #[must_use]
    pub const fn feature(self) -> AlgorithmFeature {
        match self {
            Self::Genres => AlgorithmFeature::Genres,
            Self::Tags => AlgorithmFeature::Tags,
            Self::Studios => AlgorithmFeature::StudiosMain,
            Self::MediaTypes => AlgorithmFeature::MediaType,
            Self::Formats => AlgorithmFeature::Format,
            Self::Seasons => AlgorithmFeature::Season,
            Self::Countries => AlgorithmFeature::Country,
            Self::ReleaseStatuses => AlgorithmFeature::ReleaseStatus,
            Self::Sources => AlgorithmFeature::Origin,
        }
    }
}

/// Per item code, its item value in one band and how many of its titles the list scored high.
pub trait BandTasteSource {
    fn taste_of_band(&self, band: Band) -> &[f64];
    fn liked_titles_of_item(&self) -> &[f64];
}

impl BandTasteSource for ItemValues<'_, '_> {
    fn taste_of_band(&self, band: Band) -> &[f64] {
        ItemValues::taste_of_band(self, band)
    }

    fn liked_titles_of_item(&self) -> &[f64] {
        &self.liked_titles_of_item
    }
}

pub struct ContentGroup<'pool, 'media, Values> {
    pub name: ContentGroupName,
    pub entries: &'pool PairEntries<'media>,
    pub values: &'pool Values,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ContentItem<'media> {
    pub group: ContentGroupName,
    pub kind: AffinityKind,
    pub key: &'media str,
    pub value: f64,
}

/// A title without a value in a single-value feature has no item.
fn items_of_feature<'media>(row: &FeatureRow<'media>, feature: AlgorithmFeature) -> Vec<&'media str> {
    let position_in = |columns: &[AlgorithmFeature]| columns.iter().position(|&column| column == feature);
    if let Some(position) = position_in(&CATEGORICAL_COLUMNS) {
        return row.categories.get(position).copied().flatten().into_iter().collect();
    }
    position_in(&MULTI_VALUE_COLUMNS)
        .and_then(|position| row.multi_values.get(position))
        .cloned()
        .unwrap_or_default()
}

/// Each item with a value, read in its band; an item the pool never saw is left out.
#[must_use]
pub fn list_row_contents<'media, Values: BandTasteSource>(
    groups: &[ContentGroup<'_, 'media, Values>],
    row: &FeatureRow<'media>,
    maximum_score: f64,
) -> Vec<ContentItem<'media>> {
    let mut contents = Vec::new();
    for group in groups {
        let feature = group.name.feature();
        let weights = weights_of_base(row, AffinityBase::Field(feature));
        for (position, key) in items_of_feature(row, feature).into_iter().enumerate() {
            let measured = group
                .entries
                .item_codes
                .get(&AffinityKey::Text(key))
                .and_then(|&item_code| {
                    let item_code = usize::try_from(item_code).ok()?;
                    let band = band_of_item(group.entries, item_code, weights, position);
                    let taste = *group.values.taste_of_band(band).get(item_code)?;
                    let liked_titles = *group.values.liked_titles_of_item().get(item_code)?;
                    measure_taste(taste, liked_titles > 0.0, maximum_score)
                });
            contents.extend(measured.map(|measured| ContentItem {
                group: group.name,
                kind: measured.kind,
                key,
                value: measured.affinity_value,
            }));
        }
    }
    contents
}
