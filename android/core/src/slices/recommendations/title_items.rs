//! The items a title has in every ranked group, as `title_items.ts`.
use super::affinity_base::AffinityBase;
use super::encoder_contents::ContentGroupName;
use super::feature_row::{FeatureRow, row_keys};
use super::math::cluster_keys::NumberCluster;
use super::number_groups::NumberGroup;
use crate::kernel::storage::StoredName;
use crate::slices::algorithm_filter::AlgorithmFeature;
use crate::slices::catalog::MediaId;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RankedGroup {
    Content(ContentGroupName),
    Number(AlgorithmFeature),
}

impl RankedGroup {
    #[must_use]
    pub fn name(self) -> &'static str {
        match self {
            Self::Content(content) => content.wire_name(),
            Self::Number(column) => column.wire_name(),
        }
    }
}

/// Named as the ranking of the group names them.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TitleGroupItems {
    pub group: RankedGroup,
    pub item_names: Vec<String>,
}

/// A group the title has nothing in is left out.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TitleItems {
    pub media_id: MediaId,
    pub groups: Vec<TitleGroupItems>,
}

/// What names the items of a row: the bases in the order of the row keys, the clusterings and number groups.
#[derive(Debug, Clone, Copy)]
pub struct TitleItemsSource<'source> {
    pub bases: &'source [AffinityBase],
    pub clusters: &'source [NumberCluster],
    pub number_groups: &'source [NumberGroup],
}

/// A number is named as the range it falls in.
#[must_use]
pub fn list_row_items(source: TitleItemsSource<'_>, row: &FeatureRow<'_>) -> TitleItems {
    let keys_of_bases = row_keys(row, source.clusters);
    let keys_of = |base: AffinityBase| {
        source
            .bases
            .iter()
            .position(|&own| own == base)
            .and_then(|position| keys_of_bases.get(position))
            .map_or(&[][..], Vec::as_slice)
    };
    let content_items = ContentGroupName::ALL.iter().map(|&content| TitleGroupItems {
        group: RankedGroup::Content(content),
        item_names: keys_of(AffinityBase::Field(content.feature()))
            .iter()
            .map(ToString::to_string)
            .collect(),
    });
    let number_items = source.number_groups.iter().map(|group| TitleGroupItems {
        group: RankedGroup::Number(group.column),
        item_names: keys_of(group.cluster_base)
            .iter()
            .filter_map(|&key| group.range_label_of_bin(key).map(str::to_owned))
            .collect(),
    });
    TitleItems {
        media_id: row.media_id,
        groups: content_items
            .chain(number_items)
            .filter(|group| !group.item_names.is_empty())
            .collect(),
    }
}
