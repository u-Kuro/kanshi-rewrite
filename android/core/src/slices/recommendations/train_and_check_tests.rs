use super::booster_prediction::predict_rows;
use super::booster_training::TrainingSettings;
use super::train_and_check::train_and_check;
use super::training_matrix::TrainingInput;
use super::work_observer_test_support::RecordingObserver;

const ROW_COUNT: u8 = 40;

fn trained_rows(label_of_row: impl Fn(u8) -> f32) -> Option<usize> {
    let mut settings = TrainingSettings::from_contract().expect("the contract parses");
    settings.num_round = 3;
    let input = TrainingInput {
        feature_values: (0..ROW_COUNT).map(f32::from).collect(),
        labels: (0..ROW_COUNT).map(label_of_row).collect(),
        row_count: usize::from(ROW_COUNT),
        column_count: 1,
    };
    let trained = train_and_check(&input, &settings, &mut RecordingObserver::default()).expect("trains");
    trained.map(|trained| {
        let predicted = predict_rows(&trained.model, &input.feature_values, input.column_count).expect("predicts");
        assert_eq!(trained.training_predictions, predicted);
        predicted.len()
    })
}

#[test]
fn gives_the_training_predictions_only_of_a_model_that_splits() {
    assert_eq!(trained_rows(f32::from), Some(usize::from(ROW_COUNT)));
    assert_eq!(trained_rows(|_| 5.0), None);
}
