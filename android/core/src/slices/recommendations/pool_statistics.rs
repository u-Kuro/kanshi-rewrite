//! What is counted once over the whole pool, as `pool_statistics.ts`.
use std::collections::HashMap;

use super::feature_media::FeatureMedia;
use super::feature_row::{
    AffinityKey, CATEGORICAL_COLUMNS, FeatureRow, MULTI_VALUE_COLUMNS, NUMBER_COLUMNS, media_group, row_keys,
};
use super::math::cluster_keys::{CLUSTER_METHODS, ClusterFitError, NumberCluster, cluster_keys};
use super::math::numeric_array_math::{count_as_number, count_as_u32};
use super::math::popularity_bins::popularity_bins;
use super::pair_entries::{PairEntries, PairEntriesBuilder};
use crate::slices::algorithm_filter::AlgorithmFeature;
use crate::slices::catalog::MediaId;

pub(super) const PROGRESS_ROW_INTERVAL: usize = 512;
/// Only the pairs of this base are split into bands.
const BANDED_COLUMN: AlgorithmFeature = AlgorithmFeature::Tags;
const POPULARITY_COLUMN: AlgorithmFeature = AlgorithmFeature::Popularity;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PoolWorkStage {
    Rows,
    ClusterFits,
    ClusterRowKeys,
}

#[derive(Debug)]
pub struct PoolStatistics<'media> {
    pub clusters: Vec<NumberCluster>,
    pub row_of_media_id: HashMap<MediaId, usize>,
    /// The rows of each media group.
    pub media_rows: Vec<Vec<usize>>,
    pub bin_of_row: Vec<u32>,
    /// The categorical and multi value bases, then one per cluster.
    pub entries_per_base: Vec<PairEntries<'media>>,
}

fn report_row_progress(
    on_work: &mut impl FnMut(PoolWorkStage, f64),
    stage: PoolWorkStage,
    row_position: usize,
    size: usize,
) {
    if row_position.is_multiple_of(PROGRESS_ROW_INTERVAL) {
        on_work(stage, count_as_number(row_position) / count_as_number(size));
    }
}

fn fit_clusters(
    numbers_of_row: &[[f64; NUMBER_COLUMNS.len()]],
    on_work: &mut impl FnMut(PoolWorkStage, f64),
) -> Result<Vec<NumberCluster>, ClusterFitError> {
    let mut clusters = Vec::new();
    for column_index in 0..NUMBER_COLUMNS.len() {
        let fraction = count_as_number(column_index) / count_as_number(NUMBER_COLUMNS.len());
        on_work(PoolWorkStage::ClusterFits, fraction);
        let known_values: Vec<f64> = numbers_of_row
            .iter()
            .map(|numbers| numbers[column_index])
            .filter(|value| !value.is_nan())
            .collect();
        if known_values.is_empty() {
            continue;
        }
        for method in CLUSTER_METHODS {
            let cuts = method.fit_cuts(&known_values)?;
            if !cuts.is_empty() {
                clusters.push(NumberCluster {
                    column_index,
                    cuts,
                    method,
                });
            }
        }
    }
    Ok(clusters)
}

/// # Errors
/// A number column cannot be cut into clusters.
pub fn fit_pool_statistics<'media>(
    pool: &'media [FeatureMedia],
    build_row: impl Fn(&'media FeatureMedia) -> FeatureRow<'media>,
    mut on_work: impl FnMut(PoolWorkStage, f64),
) -> Result<PoolStatistics<'media>, ClusterFitError> {
    let size = pool.len();
    let mut numbers_of_row = Vec::with_capacity(size);
    let mut row_of_media_id = HashMap::with_capacity(size);
    let mut rows_of_group: Vec<(&str, Vec<usize>)> = Vec::new();
    let mut base_builders: Vec<PairEntriesBuilder<'media>> = CATEGORICAL_COLUMNS
        .iter()
        .chain(&MULTI_VALUE_COLUMNS)
        .map(|&column| PairEntriesBuilder::new(column == BANDED_COLUMN))
        .collect();
    // In id order, so sums and ties never depend on the order of the export.
    let mut ordered_pool: Vec<&'media FeatureMedia> = pool.iter().collect();
    ordered_pool.sort_by_key(|media| media.media_id);
    for (row_position, media) in ordered_pool.into_iter().enumerate() {
        report_row_progress(&mut on_work, PoolWorkStage::Rows, row_position, size);
        let row = build_row(media);
        numbers_of_row.push(row.numbers);
        row_of_media_id.insert(row.media_id, row_position);
        let group = media_group(&row);
        match rows_of_group.iter_mut().find(|(name, _)| *name == group) {
            Some((_, rows)) => rows.push(row_position),
            None => rows_of_group.push((group, vec![row_position])),
        }
        for (builder, affinity_items) in base_builders.iter_mut().zip(row_keys(&row, &[])) {
            builder.add_row_pairs(count_as_u32(row_position), &affinity_items, &row.tag_weights);
        }
    }
    let clusters = fit_clusters(&numbers_of_row, &mut on_work)?;
    let mut cluster_builders: Vec<PairEntriesBuilder<'media>> =
        clusters.iter().map(|_| PairEntriesBuilder::new(false)).collect();
    for (row_position, numbers) in numbers_of_row.iter().enumerate() {
        report_row_progress(&mut on_work, PoolWorkStage::ClusterRowKeys, row_position, size);
        let positions = cluster_keys(&clusters, |column_index| numbers[column_index]);
        for (builder, position) in cluster_builders.iter_mut().zip(positions) {
            if let Some(position) = position {
                builder.add_row_pairs(count_as_u32(row_position), &[AffinityKey::Cluster(position)], &[]);
            }
        }
    }
    let media_rows: Vec<Vec<usize>> = rows_of_group.into_iter().map(|(_, rows)| rows).collect();
    let popularity_position = NUMBER_COLUMNS.iter().position(|&column| column == POPULARITY_COLUMN);
    let popularity_values: Vec<f64> = numbers_of_row
        .iter()
        .map(|numbers| popularity_position.map_or(f64::NAN, |position| numbers[position]))
        .collect();
    Ok(PoolStatistics {
        clusters,
        row_of_media_id,
        bin_of_row: popularity_bins(&media_rows, &popularity_values),
        media_rows,
        entries_per_base: base_builders
            .into_iter()
            .chain(cluster_builders)
            .map(PairEntriesBuilder::finish)
            .collect(),
    })
}
