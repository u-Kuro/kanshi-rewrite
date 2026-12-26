use super::affinity_base::AffinityBase;
use super::encoder_contents::BandTasteSource;
use super::encoder_items::BandAffinitySource;
use super::feature_encoder::{EncoderFitInput, FeatureEncoder, fit_list_evidence, item_values_of_bases};
use super::feature_media::FeatureMedia;
use super::feature_media_test_support::{base_media, row_of, text};
use super::feature_row::{AffinityKey, FeatureRow};
use super::item_values::Band;
use super::math::cluster_keys::{ClusterMethod, NumberCluster};
use super::pair_entries::{PairEntries, PairEntriesBuilder};
use super::pool_statistics::fit_pool_statistics;
use super::value_contribution::ValueContribution;
use crate::slices::algorithm_filter::AlgorithmFeature;
use crate::slices::catalog::MediaId;

pub(super) const SCORE_BASE: AffinityBase = AffinityBase::Cluster {
    column: AlgorithmFeature::WeightedScore,
    method: ClusterMethod::Density,
};

pub(super) fn score_clusters() -> [NumberCluster; 1] {
    [NumberCluster {
        column_index: 0,
        cuts: vec![50.0],
        method: ClusterMethod::Density,
    }]
}

/// Fixed affinities per item code: the weak band reads one list, every other band the other.
pub(super) struct FixedAffinities {
    pub(super) strong: Vec<f64>,
    pub(super) weak: Vec<f64>,
}

impl BandAffinitySource for FixedAffinities {
    fn affinity_of_band(&self, band: Band) -> &[f64] {
        if band == Band::Weak { &self.weak } else { &self.strong }
    }
}

pub(super) const MAXIMUM_SCORE: f64 = 10.0;
pub(super) const HIGH_TASTE: f64 = 0.9;
pub(super) const LOW_TASTE: f64 = 0.1;
pub(super) const NEUTRAL_TASTE: f64 = 0.5;

pub(super) struct FixedTastes {
    pub(super) bands: FixedAffinities,
    pub(super) liked_titles: Vec<f64>,
}

impl BandTasteSource for FixedTastes {
    fn taste_of_band(&self, band: Band) -> &[f64] {
        self.bands.affinity_of_band(band)
    }

    fn liked_titles_of_item(&self) -> &[f64] {
        &self.liked_titles
    }
}

pub(super) fn tastes(strong: &[f64], weak: &[f64], liked_titles: &[f64]) -> FixedTastes {
    FixedTastes {
        bands: FixedAffinities {
            strong: strong.to_vec(),
            weak: weak.to_vec(),
        },
        liked_titles: liked_titles.to_vec(),
    }
}

pub(super) fn entries_of_keys(keys: &[AffinityKey<'static>], median_ranks: Option<&[u8]>) -> PairEntries<'static> {
    let mut builder = PairEntriesBuilder::new(median_ranks.is_some());
    let no_ranks = vec![0; keys.len()];
    builder.add_row_pairs(0, keys, median_ranks.unwrap_or(&no_ranks));
    builder.finish()
}

pub(super) fn entries_of(keys: &[&'static str], median_ranks: Option<&[u8]>) -> PairEntries<'static> {
    let keys: Vec<AffinityKey<'static>> = keys.iter().copied().map(AffinityKey::Text).collect();
    entries_of_keys(&keys, median_ranks)
}

pub(super) const USER_SCORES: [f64; 4] = [10.0, 9.0, 2.0, 1.0];

/// Two action titles and two drama ones.
pub(super) fn pool() -> Vec<FeatureMedia> {
    [(1, "Action"), (2, "Action"), (3, "Drama"), (4, "Drama")]
        .map(|(media_id, genre)| FeatureMedia {
            media_id: MediaId::new(media_id).unwrap(),
            genres: vec![text(genre)],
            ..base_media()
        })
        .into()
}

/// An encoder fitted on the pool, whose titles are also the list, scored `USER_SCORES`.
pub(super) fn with_fitted_encoder(check: impl FnOnce(&FeatureEncoder<'_, '_>, &[FeatureRow<'_>])) {
    let pool = pool();
    let statistics = fit_pool_statistics(&pool, row_of, |_, _| {}).unwrap();
    let user_rows: Vec<FeatureRow<'_>> = pool.iter().map(row_of).collect();
    let input = EncoderFitInput {
        statistics: &statistics,
        user_rows: &user_rows,
        user_scores: &USER_SCORES,
        train_positions: &[0, 1, 2, 3],
        score_maximum: MAXIMUM_SCORE,
    };
    let evidence = fit_list_evidence(input);
    let values = item_values_of_bases(&statistics, &evidence);
    let encoder = FeatureEncoder::new(input, &values, ValueContribution::default()).unwrap();
    check(&encoder, &user_rows);
}
