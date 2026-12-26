use super::booster_training::TrainingSettings;
use super::build_recommendations::{BuildObserver, BuildStage, RecommendationBuildInput};
use super::feature_media::FeatureMedia;
use super::feature_media_test_support::{base_media, percent, text};
use crate::slices::catalog::MediaId;

pub(super) const LISTED: usize = 40;
const POOL_SIZE: u32 = 60;

#[derive(Default)]
pub(super) struct StageRecorder {
    pub(super) cancelled: bool,
    pub(super) stages: Vec<BuildStage>,
}

impl BuildObserver for StageRecorder {
    fn is_cancelled(&self) -> bool {
        self.cancelled
    }

    fn progressed(&mut self, stage: BuildStage, share: f64) {
        assert!((0.0..=1.0).contains(&share));
        self.stages.push(stage);
    }
}

/// A pool whose even positions are action titles and odd ones drama titles, and a user who likes action.
pub(super) struct TasteFixture {
    pub(super) pool: Vec<FeatureMedia>,
    pub(super) user_scores: Vec<f64>,
    pub(super) train_positions: Vec<usize>,
    pub(super) settings: TrainingSettings,
}

impl TasteFixture {
    pub(super) fn new() -> Self {
        let pool = (0..POOL_SIZE)
            .map(|position| FeatureMedia {
                media_id: MediaId::new(position + 1).unwrap(),
                genres: vec![text(if position % 2 == 0 { "Action" } else { "Drama" })],
                weighted_score: Some(percent(70)),
                popularity: Some(1000),
                ..base_media()
            })
            .collect();
        let mut settings = TrainingSettings::from_contract().unwrap();
        settings.num_round = 10;
        Self {
            pool,
            user_scores: [9.0, 4.0].repeat(LISTED / 2),
            train_positions: (0..LISTED).collect(),
            settings,
        }
    }

    /// The first titles of the pool are the listed ones.
    pub(super) fn input(&self) -> RecommendationBuildInput<'_> {
        RecommendationBuildInput {
            pool: &self.pool,
            user_media: &self.pool[..LISTED],
            user_scores: &self.user_scores,
            train_positions: &self.train_positions,
            excluded_features: &[],
            value_choices: &[],
            settings: &self.settings,
        }
    }
}
