//! The cases of the web training row tests.
use super::training_rows::{
    RelationEdge, TrainingEntry, TrainingRowOptions, minimum_training_rows, select_training_rows,
};
use crate::kernel::anilist_enums::MediaRelationType;
use crate::slices::catalog::MediaId;

fn id(value: u32) -> MediaId {
    MediaId::new(value).unwrap()
}

fn entry(media_id: u32, score: f64) -> TrainingEntry {
    TrainingEntry {
        media_id: MediaId::new(media_id),
        score,
        popularity: None,
        relation_edges: Vec::new(),
    }
}

fn linked(media_id: u32, score: f64, related: u32, relation_type: MediaRelationType) -> TrainingEntry {
    TrainingEntry {
        relation_edges: vec![RelationEdge {
            relation_type,
            related_media_id: MediaId::new(related),
        }],
        ..entry(media_id, score)
    }
}

#[test]
fn the_minimum_follows_the_child_weight_and_the_sample_rate() {
    let cases = [
        (1.550_921_972_816_964_6e-5, 0.873_476_799_965_257_7, 3),
        (2.5, 1.0, 6),
        (1.0, 0.0, 2),
        (1.0, 0.5, 4),
    ];
    for (min_child_weight, subsample, expected) in cases {
        let options = TrainingRowOptions {
            min_child_weight,
            subsample,
        };
        assert_eq!(minimum_training_rows(options), expected);
    }
}

#[test]
fn only_scored_entries_with_an_id_train() {
    let too_few = [entry(11, 90.0), entry(12, 70.0), entry(13, 0.0)];
    assert_eq!(select_training_rows(&too_few, 3), None);
    // An id of 0 is no id, so it takes no row index.
    let mixed = [entry(0, 90.0), entry(11, f64::NAN), entry(12, 0.0), entry(13, 70.0)];
    assert_eq!(select_training_rows(&mixed, 1), Some(vec![2]));
    let same_story = [linked(13, 90.0, 14, MediaRelationType::Sequel), entry(14, 80.0)];
    assert_eq!(select_training_rows(&same_story, 2), None);
}

#[test]
fn ties_go_to_the_more_popular_then_the_earlier_title() {
    let entries: Vec<TrainingEntry> = [Some(10.0), Some(500.0), Some(0.0), None]
        .into_iter()
        .zip(11..)
        .map(|(popularity, media_id)| TrainingEntry {
            popularity,
            ..entry(media_id, 80.0)
        })
        .collect();
    assert_eq!(select_training_rows(&entries, 1), Some(vec![1, 0, 2, 3]));
}

#[test]
fn only_same_story_relations_stand_for_a_title() {
    let edge = |relation_type, related_media_id| RelationEdge {
        relation_type,
        related_media_id,
    };
    let first = TrainingEntry {
        relation_edges: vec![
            edge(MediaRelationType::SideStory, Some(id(12))),
            edge(MediaRelationType::Character, Some(id(13))),
            edge(MediaRelationType::Prequel, None),
        ],
        ..entry(11, 90.0)
    };
    let entries = [first, entry(12, 80.0), entry(13, 70.0)];
    assert_eq!(select_training_rows(&entries, 1), Some(vec![0, 2]));
}

#[test]
fn a_compilation_and_what_it_holds_are_one_story() {
    for relation_type in [MediaRelationType::Compilation, MediaRelationType::Contains] {
        let entries = [linked(11, 90.0, 12, relation_type), entry(12, 80.0)];
        assert_eq!(select_training_rows(&entries, 1), Some(vec![0]));
    }
}

#[test]
fn a_relation_only_counts_from_the_title_that_lists_it() {
    let entries = [linked(11, 70.0, 12, MediaRelationType::Adaptation), entry(12, 90.0)];
    assert_eq!(select_training_rows(&entries, 1), Some(vec![1, 0]));
}
