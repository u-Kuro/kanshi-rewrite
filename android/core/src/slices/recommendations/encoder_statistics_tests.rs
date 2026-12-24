//! The cases of the web pair entry, list evidence, item value, pool statistics and affinity kind tests.
use std::collections::HashMap;

use super::affinity_base::AffinityBase;
use super::affinity_kind::{AffinityKind, MeasuredTaste, measure_taste};
use super::base_sources::base_source_of;
use super::feature_media::FeatureMedia;
use super::feature_media_test_support::{DECIMAL_SEASON_YEAR, base_media, percent, tag, text};
use super::feature_row::{AffinityKey, NUMBER_COLUMNS, build_feature_row};
use super::item_values::{Band, ItemValues};
use super::list_evidence::{EvidenceLayout, LIKED_SCORE_SHARE, ListEvidence, collect_list_evidence};
use super::math::cluster_keys::{CLUSTER_METHODS, cluster_keys};
use super::pair_entries::{PairEntries, PairEntriesBuilder};
use super::pool_statistics::{PoolStatistics, PoolWorkStage, fit_pool_statistics};
use crate::kernel::anilist_enums::MediaType;
use crate::slices::algorithm_filter::AlgorithmFeature;
use crate::slices::catalog::MediaId;

fn assert_close(computed: &[f64], expected: &[f64]) {
    assert_eq!(computed.len(), expected.len(), "{computed:?}");
    for (computed_value, expected_value) in computed.iter().zip(expected) {
        assert!(
            (computed_value - expected_value).abs() < 1e-9,
            "{computed:?} is not {expected:?}"
        );
    }
}

/// The item names in the order of their codes.
fn names_by_code(entries: &PairEntries<'_>) -> Vec<String> {
    let mut coded: Vec<(u32, String)> = entries
        .item_codes
        .iter()
        .map(|(key, code)| {
            let name = match key {
                AffinityKey::Text(name) => (*name).to_owned(),
                AffinityKey::Cluster(position) => position.to_string(),
            };
            (*code, name)
        })
        .collect();
    coded.sort();
    coded.into_iter().map(|(_, name)| name).collect()
}

fn keys<'name>(names: &[&'name str]) -> Vec<AffinityKey<'name>> {
    names.iter().copied().map(AffinityKey::Text).collect()
}

type AddedRow = (u32, &'static [&'static str], &'static [u8]);

fn entries_of(is_banded: bool, added_rows: &[AddedRow]) -> PairEntries<'static> {
    let mut builder = PairEntriesBuilder::new(is_banded);
    for &(row, names, ranks) in added_rows {
        builder.add_row_pairs(row, &keys(names), ranks);
    }
    builder.finish()
}

#[test]
fn pairs_are_coded_in_order_of_first_appearance() {
    let entries = entries_of(
        false,
        &[
            (0, &["Action", "Comedy"], &[]),
            (1, &["Comedy", "Drama"], &[]),
            (2, &["Action"], &[]),
        ],
    );
    assert_eq!(names_by_code(&entries), ["Action", "Comedy", "Drama"]);
    assert_eq!(entries.row_of_pair, [0, 0, 1, 1, 2]);
    assert_eq!(entries.item_code_of_pair, [0, 1, 1, 2, 0]);
    assert!(entries.banding.is_none());
    let mut builder = PairEntriesBuilder::new(false);
    builder.add_row_pairs(0, &[AffinityKey::Text("1"), AffinityKey::Cluster(1)], &[]);
    assert_eq!(builder.finish().item_codes.len(), 2);
}

#[test]
fn a_pair_is_strong_above_the_median_rank_of_its_item() {
    type Case = (&'static [AddedRow], &'static [f64], &'static [bool]);
    let cases: [Case; 5] = [
        (
            &[
                (0, &["Shonen", "Seinen"], &[5, 9]),
                (1, &["Shonen"], &[2]),
                (2, &["Shonen", "Josei"], &[8, 4]),
            ],
            &[5.0, 9.0, 4.0],
            &[false, false, false, true, false],
        ),
        (
            &[
                (0, &["Mecha"], &[1]),
                (1, &["Mecha", "Space"], &[4, 2]),
                (2, &["Mecha"], &[9]),
                (3, &["Mecha"], &[6]),
            ],
            &[5.0, 2.0],
            &[false, false, false, true, true],
        ),
        (&[(0, &["Idol"], &[3]), (1, &["Idol"], &[3])], &[3.0], &[false, false]),
        (&[(0, &[], &[]), (1, &["Sports"], &[8])], &[8.0], &[false]),
        (&[], &[], &[]),
    ];
    for (added_rows, medians, strong_flags) in cases {
        let banding = entries_of(true, added_rows).banding.unwrap();
        assert_close(&banding.median_rank_of_item_code, medians);
        assert_eq!(banding.is_strong_pair, strong_flags);
    }
}

#[test]
#[should_panic(expected = "one rank per item")]
fn a_banded_row_needs_a_rank_for_every_item() {
    entries_of(true, &[(0, &["Action", "Drama"], &[4])]);
}

const SCORE_MAXIMUM: f64 = 7.5;

fn id(value: u32) -> MediaId {
    MediaId::new(value).unwrap()
}

/// Four rows of one media group in one bin; row n holds media 4410 + n.
fn evidence_of(listed: &[(u32, f64)]) -> ListEvidence {
    let row_of_media_id: HashMap<MediaId, usize> = (0..4).map(|row| (id(4410 + row), row as usize)).collect();
    let layout = EvidenceLayout {
        row_of_media_id: &row_of_media_id,
        media_rows: &[vec![0, 1, 2, 3]],
        bin_of_row: &[0; 4],
    };
    let listed_scores: Vec<(MediaId, f64)> = listed.iter().map(|&(media, score)| (id(media), score)).collect();
    collect_list_evidence(layout, &listed_scores, SCORE_MAXIMUM)
}

#[test]
fn listed_titles_are_picked_fitted_when_scored_and_liked_from_the_liked_share() {
    type Case<'case> = (&'case [(u32, f64)], [bool; 4], [bool; 4], [bool; 4]);
    let liked = LIKED_SCORE_SHARE * SCORE_MAXIMUM;
    let (yes, no) = (true, false);
    let cases: [Case<'_>; 4] = [
        (
            &[(4412, SCORE_MAXIMUM), (4410, SCORE_MAXIMUM)],
            [yes, no, yes, no],
            [yes, no, yes, no],
            [yes, no, yes, no],
        ),
        (
            &[(4411, f64::NAN), (4413, SCORE_MAXIMUM)],
            [no, yes, no, yes],
            [no, no, no, yes],
            [no, no, no, yes],
        ),
        (
            &[(4410, liked), (4411, liked - 1.0)],
            [yes, yes, no, no],
            [yes, yes, no, no],
            [yes, no, no, no],
        ),
        (
            &[(9917, SCORE_MAXIMUM), (4412, liked - 1.0)],
            [no, no, yes, no],
            [no, no, yes, no],
            [no; 4],
        ),
    ];
    for (listed, picked, fitted, high) in cases {
        let evidence = evidence_of(listed);
        assert_eq!(evidence.picked, picked);
        assert_eq!(evidence.fitted, fitted);
        assert_eq!(evidence.high, high);
    }
}

#[test]
fn the_expected_pick_share_is_the_share_of_the_bin_that_was_picked() {
    assert_close(&evidence_of(&[(4411, SCORE_MAXIMUM)]).expected_pick_share, &[0.25; 4]);
    let every_row: Vec<(u32, f64)> = (4410..4414).map(|media| (media, SCORE_MAXIMUM)).collect();
    assert_close(&evidence_of(&every_row).expected_pick_share, &[1.0; 4]);
    assert_close(&evidence_of(&[]).expected_pick_share, &[0.0; 4]);
}

fn evidence_of_titles(picked: [bool; 4], liked: [bool; 4], expected_pick_share: [f64; 4]) -> ListEvidence {
    ListEvidence {
        picked: picked.to_vec(),
        fitted: vec![true; 4],
        high: liked.to_vec(),
        expected_pick_share: expected_pick_share.to_vec(),
    }
}

#[test]
fn item_values_follow_the_picks_and_the_liked_share() {
    let entries = entries_of(
        false,
        &[
            (0, &["Bakumatsu"], &[]),
            (1, &["Bakumatsu"], &[]),
            (2, &["Curling"], &[]),
            (3, &["Curling"], &[]),
        ],
    );
    let evidence = evidence_of_titles(
        [true, true, false, false],
        [true, true, false, false],
        [0.25, 0.25, 0.75, 0.75],
    );
    let values = ItemValues::new(&entries, &evidence);
    assert_close(&values.liked_ratio_of_item, &[5.0 / 3.0, 1.0 / 3.0]);
    assert_close(&values.liked_titles_of_item, &[2.0, 0.0]);
    for band in [Band::All, Band::Strong, Band::Weak] {
        assert_close(values.lift_of_band(band), &[2.0, 0.4]);
    }
    assert_close(values.taste_of_band(Band::Strong), &[10.0 / 13.0, 2.0 / 17.0]);
    assert_close(values.affinity_of_band(Band::Strong), &[1.0, 0.0]);

    let [format, tags, genres] = [
        AlgorithmFeature::Format,
        AlgorithmFeature::Tags,
        AlgorithmFeature::Genres,
    ]
    .map(AffinityBase::Field);
    let bases = [format, tags];
    let entries_per_base = [entries.clone(), entries.clone()];
    let values_per_base = [
        ItemValues::new(&entries_per_base[0], &evidence),
        ItemValues::new(&entries_per_base[1], &evidence),
    ];
    let source = base_source_of(tags, &bases, &entries_per_base, &values_per_base).unwrap();
    assert!(std::ptr::eq(source.entries, &raw const entries_per_base[1]));
    assert!(std::ptr::eq(source.values, &raw const values_per_base[1]));
    assert!(base_source_of(genres, &bases, &entries_per_base, &values_per_base).is_none());
}

#[test]
fn the_weak_and_strong_pairs_of_a_banded_base_are_read_apart() {
    let entries = entries_of(
        true,
        &[
            (0, &["Bakumatsu"], &[1]),
            (1, &["Bakumatsu"], &[2]),
            (2, &["Bakumatsu"], &[3]),
            (3, &["Bakumatsu"], &[4]),
        ],
    );
    let evidence = evidence_of_titles([true, false, true, true], [true; 4], [0.5; 4]);
    let values = ItemValues::new(&entries, &evidence);
    assert_close(values.lift_of_band(Band::Weak), &[1.0]);
    assert_close(values.lift_of_band(Band::Strong), &[1.5]);
}

#[test]
fn a_taste_is_scaled_rounded_and_given_its_kind() {
    let measured = |affinity_value, kind| Some(MeasuredTaste { affinity_value, kind });
    assert_eq!(measure_taste(0.5, true, 10.0), None);
    assert_eq!(measure_taste(0.9, true, 10.0), measured(8.0, AffinityKind::Favorite));
    assert_eq!(measure_taste(0.9, false, 10.0), measured(8.0, AffinityKind::Other));
    assert_eq!(measure_taste(0.2, true, 10.0), measured(-6.0, AffinityKind::Disliked));
    // An exact half rounds away from zero, as `toFixed` does.
    assert_eq!(measure_taste(0.5625, false, 1.0), measured(0.13, AffinityKind::Other));
}

fn tags_at(position: u8) -> Vec<super::feature_media::FeatureTag> {
    let rank = 40 + position % 50;
    match position % 3 {
        0 => vec![tag("Mecha", rank), tag("Space", rank + 1)],
        1 => vec![tag("Space", rank)],
        _ => Vec::new(),
    }
}

fn pool_media(position: u32) -> FeatureMedia {
    let small = u8::try_from(position % 250).unwrap();
    let popularity = match position {
        _ if position % 11 == 10 => None,
        0..25 => Some(100 + position * 3),
        _ => Some(6000 + position * 5),
    };
    FeatureMedia {
        media_id: id(50_000 - position * 13),
        media_type: if position.is_multiple_of(5) {
            MediaType::Manga
        } else {
            MediaType::Anime
        },
        popularity,
        weighted_score: Some(percent(50 + small % 40)),
        genres: if position.is_multiple_of(2) {
            vec![text("Action")]
        } else {
            vec![text("Action"), text("Drama")]
        },
        tags: tags_at(small),
        ..base_media()
    }
}

type Report = (PoolWorkStage, f64);

fn fit(pool: &[FeatureMedia]) -> (PoolStatistics<'_>, Vec<Report>) {
    let mut reports = Vec::new();
    let statistics = fit_pool_statistics(
        pool,
        |media| build_feature_row(media, DECIMAL_SEASON_YEAR),
        |stage, fraction| reports.push((stage, fraction)),
    )
    .unwrap();
    (statistics, reports)
}

fn fractions_of(reports: &[Report], wanted: PoolWorkStage) -> Vec<f64> {
    reports
        .iter()
        .filter(|(stage, _)| *stage == wanted)
        .map(|(_, fraction)| *fraction)
        .collect()
}

#[test]
fn the_pool_is_counted_in_id_order_by_media_type() {
    let pool: Vec<FeatureMedia> = (0..50).map(pool_media).collect();
    let (statistics, reports) = fit(&pool);
    let mut pool_by_row: Vec<&FeatureMedia> = pool.iter().collect();
    pool_by_row.sort_by_key(|media| media.media_id);
    for (row, media) in pool_by_row.iter().enumerate() {
        assert_eq!(statistics.row_of_media_id[&media.media_id], row);
    }
    let group_sizes: Vec<usize> = statistics.media_rows.iter().map(Vec::len).collect();
    assert_eq!(group_sizes, [40, 10]);
    for rows in &statistics.media_rows {
        assert!(rows.is_sorted());
        let mut by_rank = rows.clone();
        by_rank.sort_by_key(|&row| std::cmp::Reverse(pool_by_row[row].popularity));
        let bins: Vec<u32> = by_rank.iter().map(|&row| statistics.bin_of_row[row]).collect();
        assert!(bins.windows(2).all(|pair| pair[0] < pair[1]), "{bins:?}");
    }

    let media_types = &statistics.entries_per_base[0];
    assert_eq!(names_by_code(media_types), ["ANIME", "MANGA"]);
    assert_eq!(media_types.row_of_pair.len(), 50);
    let tag_base = 7;
    for (base, entries) in statistics.entries_per_base.iter().enumerate() {
        assert_eq!(entries.banding.is_some(), base == tag_base);
    }
    let tag_count: usize = pool.iter().map(|media| media.tags.len()).sum();
    assert_eq!(statistics.entries_per_base[tag_base].row_of_pair.len(), tag_count);

    let numbers_of_row: Vec<_> = pool_by_row
        .iter()
        .map(|media| build_feature_row(media, DECIMAL_SEASON_YEAR).numbers)
        .collect();
    let mut expected_clusters = Vec::new();
    for column_index in 0..NUMBER_COLUMNS.len() {
        let known: Vec<f64> = numbers_of_row
            .iter()
            .map(|numbers| numbers[column_index])
            .filter(|value| !value.is_nan())
            .collect();
        if known.is_empty() {
            continue;
        }
        for method in CLUSTER_METHODS {
            let cuts = method.fit_cuts(&known).unwrap();
            if !cuts.is_empty() {
                expected_clusters.push((column_index, method, cuts));
            }
        }
    }
    assert!(!expected_clusters.is_empty());
    let clusters: Vec<_> = statistics
        .clusters
        .iter()
        .map(|cluster| (cluster.column_index, cluster.method, cluster.cuts.clone()))
        .collect();
    assert_eq!(clusters, expected_clusters);
    assert_eq!(statistics.entries_per_base.len(), 11 + clusters.len());
    for (cluster_position, entries) in statistics.entries_per_base[11..].iter().enumerate() {
        let names = names_by_code(entries);
        for (&row, &code) in entries.row_of_pair.iter().zip(&entries.item_code_of_pair) {
            let positions = cluster_keys(&statistics.clusters, |column| numbers_of_row[row as usize][column]);
            let expected = positions[cluster_position].unwrap().to_string();
            assert_eq!(names[code as usize], expected);
        }
    }

    assert_close(&fractions_of(&reports, PoolWorkStage::Rows), &[0.0]);
    assert_close(&fractions_of(&reports, PoolWorkStage::ClusterRowKeys), &[0.0]);
    let fit_fractions: Vec<f64> = (0..13).map(|column| f64::from(column) / 13.0).collect();
    assert_close(&fractions_of(&reports, PoolWorkStage::ClusterFits), &fit_fractions);
}

#[test]
fn row_progress_is_reported_every_interval_and_an_empty_pool_fits() {
    let pool: Vec<FeatureMedia> = (0..513).map(pool_media).collect();
    let (_, reports) = fit(&pool);
    assert_close(&fractions_of(&reports, PoolWorkStage::Rows), &[0.0, 512.0 / 513.0]);

    let (empty, _) = fit(&[]);
    assert!(empty.clusters.is_empty() && empty.media_rows.is_empty() && empty.bin_of_row.is_empty());
    assert_eq!(empty.entries_per_base.len(), 11);
    assert!(
        empty
            .entries_per_base
            .iter()
            .all(|entries| entries.row_of_pair.is_empty())
    );
}
