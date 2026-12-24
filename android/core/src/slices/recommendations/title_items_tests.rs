use super::affinity_base::affinity_bases;
use super::feature_media::FeatureMedia;
use super::feature_media_test_support::{base_media, row_of};
use super::math::cluster_keys::{ClusterMethod, NumberCluster};
use super::number_groups::build_number_groups;
use super::title_items::{TitleItemsSource, list_row_items};

const SCORE_COLUMN: usize = 0;
const POPULARITY_COLUMN: usize = 1;
const EPISODES_COLUMN: usize = 3;

fn cluster(column_index: usize, method: ClusterMethod, cuts: &[f64]) -> NumberCluster {
    NumberCluster {
        column_index,
        cuts: cuts.to_vec(),
        method,
    }
}

fn clusters() -> [NumberCluster; 4] {
    [
        cluster(SCORE_COLUMN, ClusterMethod::Density, &[0.5]),
        cluster(POPULARITY_COLUMN, ClusterMethod::Density, &[]),
        cluster(POPULARITY_COLUMN, ClusterMethod::Degree, &[0.5]),
        cluster(EPISODES_COLUMN, ClusterMethod::Degree, &[]),
    ]
}

fn listed(media: &FeatureMedia) -> Vec<(&'static str, Vec<String>)> {
    let clusters = clusters();
    let source = TitleItemsSource {
        bases: &affinity_bases(&clusters),
        clusters: &clusters,
        number_groups: &build_number_groups(&clusters),
    };
    list_row_items(source, &row_of(media))
        .groups
        .into_iter()
        .map(|group| (group.group.name(), group.item_names))
        .collect()
}

fn group(name: &'static str, items: &[&str]) -> (&'static str, Vec<String>) {
    (name, items.iter().map(|&item| item.to_owned()).collect())
}

#[test]
fn a_column_is_ranked_by_density_then_degree_and_left_out_without_a_cut() {
    let groups = build_number_groups(&clusters());
    let columns: Vec<&str> = listed(&base_media())
        .iter()
        .map(|(name, _)| *name)
        .skip_while(|&name| name != "weighted_score")
        .collect();
    assert_eq!(columns, ["weighted_score", "popularity"]);
    assert_eq!(groups.len(), 2);
    assert_eq!(groups[0].range_labels, ["Under 0.5", "0.5 or more"]);
    assert_eq!(groups[1].range_labels, ["Under 1", "1 or more"]);
}

#[test]
fn a_title_lists_its_items_and_leaves_out_an_empty_group() {
    let media = FeatureMedia {
        format: None,
        ..base_media()
    };
    let groups = listed(&media);
    assert_eq!(groups[0], group("genres", &["Action", "Drama"]));
    assert_eq!(groups[2], group("studios", &["Studio A"]));
    assert!(groups.iter().all(|(name, _)| *name != "formats"));
    assert!(groups.contains(&group("weighted_score", &["0.5 or more"])));
}
