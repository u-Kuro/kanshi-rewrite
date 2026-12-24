use super::booster_training::{TrainingError, TrainingSettings, train_booster};
use super::encoder_test_support::{MAXIMUM_SCORE, USER_SCORES, with_fitted_encoder};
use super::predict_pool::predict_pool;
use super::training_matrix::build_training_input;
use super::work_observer_test_support::RecordingObserver;

#[test]
fn predicts_the_pool_in_batches_in_its_order_and_stops_when_asked() {
    with_fitted_encoder(|encoder, user_rows| {
        let input = build_training_input(encoder, user_rows, &USER_SCORES, &[0, 1, 2, 3]).expect("listed");
        let mut settings = TrainingSettings::from_contract().expect("the contract parses");
        settings.num_round = 1;
        let model = train_booster(&input, &settings, &mut RecordingObserver::default()).expect("trains");
        let pool_rows: Vec<_> = user_rows.iter().cycle().take(513).cloned().collect();

        let mut observer = RecordingObserver::default();
        let prediction = predict_pool(&model, encoder, &pool_rows, MAXIMUM_SCORE, &mut observer).expect("predicts");
        assert_eq!(observer.reports, [(512, 513), (513, 513)]);
        assert_eq!((prediction.scores.len(), prediction.contents.len()), (513, 513));
        let listed: Vec<_> = prediction.title_items.iter().map(|items| items.media_id).collect();
        let expected: Vec<_> = pool_rows.iter().map(|row| row.media_id).collect();
        assert_eq!(listed, expected);

        let mut observer = RecordingObserver {
            cancel_after: Some(1),
            ..RecordingObserver::default()
        };
        let stopped = predict_pool(&model, encoder, &pool_rows, MAXIMUM_SCORE, &mut observer);
        assert!(matches!(stopped, Err(TrainingError::Cancelled)));
    });
}
