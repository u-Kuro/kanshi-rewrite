use super::booster_training::TrainingError;
use super::build_recommendations::{BuildError, BuildStage, RecommendationBuildInput, build_recommendations};
use super::build_recommendations_test_support::{LISTED, StageRecorder, TasteFixture};
use super::recommendation_record::RecommendationLevel;
use crate::slices::catalog::MediaId;

#[test]
fn ranks_the_liked_genre_higher_from_media_to_records_rankings_and_summary() {
    let fixture = TasteFixture::new();
    let (pool, input) = (&fixture.pool, fixture.input());
    let mut recorder = StageRecorder::default();
    let build = build_recommendations(input, &mut recorder).unwrap().unwrap();
    let ids: Vec<MediaId> = build.records.iter().map(|record| record.media_id).collect();
    assert_eq!(ids, pool.iter().map(|media| media.media_id).collect::<Vec<_>>());
    assert!(
        build
            .records
            .iter()
            .all(|record| record.predicted_score > 0.0 && record.predicted_score <= 10.0)
    );
    let (action, drama) = (build.records[50], build.records[51]);
    assert!(action.predicted_score > drama.predicted_score);
    assert!(action.adjusted_score > drama.adjusted_score);
    assert_ne!(action.level, RecommendationLevel::NotRecommended);
    assert_eq!(drama.level, RecommendationLevel::NotRecommended);
    let summary = &build.summary;
    assert!(
        summary
            .recommendation_error
            .is_some_and(|error| (0.0..=100.0).contains(&error))
    );
    assert!(summary.weighted_score_mode > 0.0 && summary.anime_popularity_mode > 0.0);
    assert!(summary.manga_popularity_mode <= 0.0 && summary.novel_popularity_mode <= 0.0);
    assert_eq!(build.pool_contents.len(), pool.len());
    assert_eq!(build.title_items.len(), pool.len());
    assert!(build.rankings.iter().any(|ranking| !ranking.entries.is_empty()));
    assert!(matches!(recorder.stages.first(), Some(BuildStage::Pool(_))));
    assert!(recorder.stages.contains(&BuildStage::TrainRounds));
    assert!(recorder.stages.contains(&BuildStage::PredictBatches));
}

#[test]
fn gives_nothing_without_a_split_and_reports_a_stop_or_a_bad_position() {
    let fixture = TasteFixture {
        user_scores: vec![7.0; LISTED],
        ..TasteFixture::new()
    };
    let input = fixture.input();
    let unsplit = build_recommendations(input, &mut StageRecorder::default());
    assert!(matches!(unsplit, Ok(None)));
    let mut stopping = StageRecorder {
        cancelled: true,
        ..StageRecorder::default()
    };
    let stopped = build_recommendations(input, &mut stopping);
    assert!(matches!(stopped, Err(BuildError::Training(TrainingError::Cancelled))));
    let outside = RecommendationBuildInput {
        train_positions: &[LISTED],
        ..input
    };
    let rejected = build_recommendations(outside, &mut StageRecorder::default());
    assert!(matches!(rejected, Err(BuildError::InvalidInput)));
}
