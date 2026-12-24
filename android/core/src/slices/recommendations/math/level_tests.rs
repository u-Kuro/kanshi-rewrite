//! The golden numbers of the web level and cluster tests, which come from the old reference code.
use super::cluster_keys::{CLUSTER_METHODS, ClusterMethod, NumberCluster, cluster_keys, cluster_name};
use super::contiguous_levels::make_levels_contiguous;
use super::density_tests::parsed;
use super::jenks_breaks::{JENKS_DEFAULT_TARGET, JenksError, contiguous_log_count_jenks_breaks};
use super::jenks_count_levels::jenks_count_levels;
use super::kdi_valley_breaks::{ValleyBreakOptions, kdi_valley_breaks};
use super::popularity_bins::{KERNEL_BIN_COUNT, popularity_bins};

#[test]
fn the_jenks_breaks_match_the_old_code() {
    let cases = [
        ("3 5 8 13 21", 0.98, ""),
        ("1 1 1 1 1 1 1 1 2 3 4 4 4 4 4 4 4 4 5 6 7 7 7 7 7 7 7 7", 0.98, "1.5"),
        (
            "1 1 1 1 1 1 1 1 1 1 2 2 2 2 2 3 4 5 5 5 5 5 6 7 7 7 7 7 7 7 7 7 7 8 9 10",
            0.98,
            "2.5",
        ),
        (
            "1 1 1 1 1 1 1 1 1 1 1 1 2 2 2 2 2 2 3 4 4 4 4 4 4 5 5 5 5 5 5 5 5 5 5 5 5 6 7 8 8 8",
            0.5,
            "5.5",
        ),
        (
            "1 2 2 3 3 3 3 4 4 4 4 4 4 4 4 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5 5",
            1.0,
            "2.5 4.5",
        ),
        ("-1.7e308 -1.7e308 -1.7e308 -1.7e308 1.7e308", 0.98, "0"),
        (
            "1 1.0000000000000002 1.0000000000000004 1.0000000000000004 1.0000000000000004 1.0000000000000004 \
             1.0000000000000004 1.0000000000000004 1.0000000000000004 1.0000000000000004 3 3 3 3 3 3 3 3",
            0.98,
            "1.0000000000000002",
        ),
    ];
    for (values, target, breaks) in cases {
        let found = contiguous_log_count_jenks_breaks(&parsed::<f64>(values), target).unwrap();
        assert_eq!(found, parsed::<f64>(breaks), "{values}");
    }
}

#[test]
fn unusable_jenks_input_is_refused() {
    for target in [0.0, 1.5, f64::NAN] {
        let refused = contiguous_log_count_jenks_breaks(&[1.0, 2.0, 2.0], target);
        assert_eq!(refused, Err(JenksError::TargetOutOfRange), "{target}");
    }
    let refused_values = [
        (vec![], JenksError::NoValues),
        (vec![1.0, f64::INFINITY], JenksError::ValueNotFinite),
    ];
    for (values, error) in refused_values {
        assert_eq!(
            contiguous_log_count_jenks_breaks(&values, JENKS_DEFAULT_TARGET),
            Err(error)
        );
    }
}

#[test]
fn the_count_levels_match_the_old_code() {
    let cases = [
        ("1 2 3 50 60 70", "4 3 2 1 1 1", 0.98, "0 1 1 2 2 2"),
        ("5", "3", 0.98, "0"),
        ("10 11 12", "1 1 1", 0.98, "0 0 0"),
        ("1 2 4 8 16 32 64 128", "5 4 3 3 2 2 1 1", 0.5, "0 0 0 1 1 1 1 1"),
        ("1 2 4 8 16 32 64 128", "5 4 3 3 2 2 1 1", 1.0, "0 1 2 3 4 5 6 7"),
        (
            "1 2 3 5 8 13 21 34 55 89 144 233",
            "30 20 15 10 8 6 4 3 2 2 1 1",
            0.98,
            "0 1 2 3 3 4 4 5 5 6 6 6",
        ),
        (
            "2 3 5 7 11 13 17 19 23 29",
            "1 1 1 1 1 1 1 1 1 1",
            0.9,
            "0 0 1 1 2 2 3 3 3 3",
        ),
        ("", "", 1.0, ""),
    ];
    for (counts, weights, target, levels) in cases {
        let found = jenks_count_levels(&parsed(counts), &parsed(weights), target);
        assert_eq!(found, parsed::<u32>(levels), "{counts} at {target}");
    }
}

#[test]
fn the_contiguous_levels_match_the_old_code() {
    let cases = [
        ("10 1 1 10 10 1", "1 0 0 1 1 0", "0 0 0 1 1 1"),
        ("2 3 4 20 3 25 30 40", "0 0 0 1 0 1 1 1", "0 0 0 0 0 1 1 1"),
        ("1 2 3 4 30 5 40 50 60", "0 0 1 1 2 1 2 2 2", "0 0 1 1 1 1 2 2 2"),
        ("5 5 9 1", "0 1 0 1", "1 1 0 0"),
        ("4 5 6 7 8", "0 0 1 1 2", "0 0 1 1 2"),
        ("", "", ""),
    ];
    for (counts, levels, contiguous) in cases {
        let repaired = make_levels_contiguous(&parsed(counts), parsed(levels));
        assert_eq!(repaired, parsed::<u32>(contiguous), "{levels}");
    }
}

#[test]
fn the_popularity_bins_match_the_old_code() {
    let cases = [
        ("500 100 900 300", "0 1 2 3", "375 875 125 625"),
        ("NaN 40 NaN 70 10", "0 1 2 3 4", "700 300 900 100 500"),
        ("90 10 50 70 30 20", "0 1 2|3 4 5", "166 833 500 166 500 833"),
        ("8 8 8 8", "3 2 1 0", "875 625 375 125"),
        ("12 6", "1|0", "500 500"),
        ("5 9 1", "0 1", "750 250 0"),
        ("NaN NaN NaN", "2 0 1", "500 833 166"),
    ];
    for (popularity, groups, bins) in cases {
        let rows_by_media_type: Vec<Vec<usize>> = groups.split('|').map(parsed).collect();
        let found = popularity_bins(&rows_by_media_type, &parsed::<f64>(popularity));
        assert_eq!(found, parsed::<u32>(bins), "{popularity} in {groups}");
    }
}

#[test]
fn more_titles_than_bins_use_the_whole_bin_range() {
    let title_count = KERNEL_BIN_COUNT + 1;
    let popularity: Vec<f64> = (0..).take(title_count).map(f64::from).collect();
    let bins = popularity_bins(&[(0..title_count).collect()], &popularity);
    assert_eq!(bins.iter().min(), Some(&0));
    assert_eq!(bins.iter().max().map(|&bin| bin as usize), Some(KERNEL_BIN_COUNT - 1));
}

#[test]
fn a_value_on_a_cut_is_above_it_for_density_and_below_it_for_degree() {
    let numbers = [7.5, 40.0, f64::NAN, 100.0];
    let cluster = |column_index, method, cuts| NumberCluster {
        column_index,
        cuts: parsed(cuts),
        method,
    };
    let clusters = [
        cluster(0, ClusterMethod::Density, "5 7.5"),
        cluster(0, ClusterMethod::Degree, "5 7.5"),
        cluster(2, ClusterMethod::Density, "1"),
        cluster(1, ClusterMethod::Degree, "10 20 30"),
        cluster(1, ClusterMethod::Density, ""),
        cluster(3, ClusterMethod::Degree, "10 20 30 50"),
    ];
    let keys = cluster_keys(&clusters, |column_index| numbers[column_index]);
    assert_eq!(keys, [Some(2), Some(1), None, Some(3), Some(0), Some(4)]);
}

#[test]
fn the_two_methods_cut_at_the_density_and_degree_boundaries() {
    let values: Vec<f64> = parsed("1 2 2 3 3 3 10 11 11 12 12 12 12 12");
    let [density, degree] = CLUSTER_METHODS.map(|method| method.fit_cuts(&values).unwrap());
    assert_eq!(
        density,
        kdi_valley_breaks(&values, ValleyBreakOptions::default()).unwrap()
    );
    assert_eq!(
        degree,
        contiguous_log_count_jenks_breaks(&values, JENKS_DEFAULT_TARGET).unwrap()
    );
    assert_eq!(cluster_name("score", ClusterMethod::Degree), "score_degree_cluster");
}
