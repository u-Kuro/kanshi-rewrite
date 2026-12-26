//! The fitted encoder: a feature row to its model columns and shown values, as `feature_encoder.ts`.
use super::affinity_base::AffinityBase;
use super::affinity_ranking::{GroupAffinityRanking, rank_group_affinities, rank_number_group_affinities};
use super::base_sources::{BaseSource, base_source_of};
use super::encoder_contents::{ContentGroup, ContentGroupName, ContentItem, list_row_contents};
use super::encoder_layout::{EncoderLayout, build_layout, collect_vocabularies};
use super::encoder_row::RowEncoder;
use super::feature_row::FeatureRow;
use super::item_values::ItemValues;
use super::list_evidence::{EvidenceLayout, ListEvidence, collect_list_evidence};
use super::number_groups::{NumberGroup, build_number_groups};
use super::pool_statistics::PoolStatistics;
use super::title_items::{TitleItems, TitleItemsSource, list_row_items};
use super::value_contribution::ValueContribution;
use crate::slices::catalog::MediaId;

#[derive(Clone, Copy)]
pub struct EncoderFitInput<'input, 'media> {
    pub statistics: &'input PoolStatistics<'media>,
    /// Every listed title of the user (planning ones included), as feature rows.
    pub user_rows: &'input [FeatureRow<'media>],
    pub user_scores: &'input [f64],
    /// Positions in the user rows whose score the encoder is fitted on.
    pub train_positions: &'input [usize],
    pub score_maximum: f64,
}

/// The score of every other listed title is unknown to the encoder.
#[must_use]
pub fn fit_list_evidence(input: EncoderFitInput<'_, '_>) -> ListEvidence {
    let mut scores = vec![f64::NAN; input.user_rows.len()];
    for &position in input.train_positions {
        if let (Some(slot), Some(&score)) = (scores.get_mut(position), input.user_scores.get(position)) {
            *slot = score;
        }
    }
    let listed_scores: Vec<(MediaId, f64)> = input.user_rows.iter().map(|row| row.media_id).zip(scores).collect();
    let layout = EvidenceLayout {
        row_of_media_id: &input.statistics.row_of_media_id,
        media_rows: &input.statistics.media_rows,
        bin_of_row: &input.statistics.bin_of_row,
    };
    collect_list_evidence(layout, &listed_scores, input.score_maximum)
}

/// In the base order of the statistics. The caller keeps them, because the encoder borrows them.
#[must_use]
pub fn item_values_of_bases<'fit, 'media>(
    statistics: &'fit PoolStatistics<'media>,
    evidence: &'fit ListEvidence,
) -> Vec<ItemValues<'fit, 'media>> {
    statistics
        .entries_per_base
        .iter()
        .map(|entries| ItemValues::new(entries, evidence))
        .collect()
}

pub struct FeatureEncoder<'fit, 'media> {
    row_encoder: RowEncoder<'fit, 'media, ItemValues<'fit, 'media>>,
    content_groups: Vec<ContentGroup<'fit, 'media, ItemValues<'fit, 'media>>>,
    number_groups: Vec<NumberGroup>,
    /// In the order of the number groups.
    number_sources: Vec<BaseSource<'fit, 'media, ItemValues<'fit, 'media>>>,
}

impl<'fit, 'media> FeatureEncoder<'fit, 'media> {
    /// None unless there are values for every base of the pool.
    #[must_use]
    pub fn new(
        input: EncoderFitInput<'fit, 'media>,
        values_per_base: &'fit [ItemValues<'fit, 'media>],
        contribution: ValueContribution,
    ) -> Option<Self> {
        let statistics = input.statistics;
        let vocabularies = collect_vocabularies(input.user_rows, &statistics.clusters);
        let layout = build_layout(vocabularies, contribution);
        let content_groups = ContentGroupName::ALL
            .iter()
            .map(|&name| {
                let BaseSource { entries, values } = base_source_of(
                    AffinityBase::Field(name.feature()),
                    &layout.bases,
                    &statistics.entries_per_base,
                    values_per_base,
                )?;
                Some(ContentGroup { name, entries, values })
            })
            .collect::<Option<Vec<_>>>()?;
        let number_groups = build_number_groups(&statistics.clusters);
        let number_sources = number_groups
            .iter()
            .map(|group| {
                base_source_of(
                    group.cluster_base,
                    &layout.bases,
                    &statistics.entries_per_base,
                    values_per_base,
                )
            })
            .collect::<Option<Vec<_>>>()?;
        let sources = statistics
            .entries_per_base
            .iter()
            .zip(values_per_base)
            .map(|(entries, values)| BaseSource { entries, values })
            .collect();
        Some(Self {
            row_encoder: RowEncoder::new(layout, &statistics.clusters, sources)?,
            content_groups,
            number_groups,
            number_sources,
        })
    }

    #[must_use]
    pub const fn layout(&self) -> &EncoderLayout<'media> {
        self.row_encoder.layout()
    }

    /// `target` has one slot per feature name of the layout.
    pub fn encode_row(&self, row: &FeatureRow<'_>, target: &mut [f64]) {
        self.row_encoder.encode_row(row, target);
    }

    #[must_use]
    pub fn contents_of_row<'row>(&self, row: &FeatureRow<'row>, maximum_score: f64) -> Vec<ContentItem<'row>>
    where
        'media: 'row,
    {
        list_row_contents(&self.content_groups, row, maximum_score)
    }

    /// Every content group, then every number group.
    #[must_use]
    pub fn rank_affinities(&self, maximum_score: f64) -> Vec<GroupAffinityRanking> {
        let numbers = self.number_groups.iter().zip(&self.number_sources);
        let contribution = &self.layout().contribution;
        self.content_groups
            .iter()
            .map(|group| {
                let base = AffinityBase::Field(group.name.feature());
                rank_group_affinities(group, maximum_score, |key| contribution.feeds(base, key))
            })
            .chain(numbers.filter_map(|(group, source)| {
                rank_number_group_affinities(group, source, maximum_score, |key| {
                    contribution.feeds(group.cluster_base, key)
                })
            }))
            .collect()
    }

    #[must_use]
    pub fn items_of_row(&self, row: &FeatureRow<'_>) -> TitleItems {
        let source = TitleItemsSource {
            bases: &self.layout().bases,
            clusters: self.row_encoder.clusters(),
            number_groups: &self.number_groups,
        };
        list_row_items(source, row)
    }
}
