use super::booster_training::{TrainingError, TrainingSettings, train_booster};
use super::training_matrix::TrainingInput;
use super::work_observer_test_support::RecordingObserver;

const ROUNDS: usize = 3;
const ROW_COUNT: u8 = 40;

fn input() -> TrainingInput {
    let values: Vec<f32> = (0..ROW_COUNT).map(f32::from).collect();
    TrainingInput {
        labels: values.clone(),
        feature_values: values,
        row_count: usize::from(ROW_COUNT),
        column_count: 1,
    }
}

fn settings(num_round: usize) -> TrainingSettings {
    let mut settings = TrainingSettings::from_contract().expect("the contract parses");
    settings.num_round = num_round;
    settings
}

#[test]
fn reports_every_round_of_the_contract_booster() {
    let mut observer = RecordingObserver::default();
    let model = train_booster(&input(), &settings(ROUNDS), &mut observer).expect("trains");
    assert_eq!(observer.reports, [(1, ROUNDS), (2, ROUNDS), (3, ROUNDS)]);
    assert_eq!(model.num_trees(), ROUNDS);
    assert!(settings(ROUNDS).model_score_max > 0.0);
}

#[test]
fn stops_when_asked_and_refuses_no_rounds() {
    for rounds_before_stop in [0, 1] {
        let mut observer = RecordingObserver {
            cancel_after: Some(rounds_before_stop),
            ..RecordingObserver::default()
        };
        let trained = train_booster(&input(), &settings(ROUNDS), &mut observer);
        assert!(matches!(trained, Err(TrainingError::Cancelled)));
        assert_eq!(observer.reports.len(), rounds_before_stop);
    }
    let trained = train_booster(&input(), &settings(0), &mut RecordingObserver::default());
    assert!(matches!(trained, Err(TrainingError::InvalidRoundCount)));
}

#[test]
fn passes_on_what_the_booster_refuses() {
    let mut short = input();
    short.row_count += 1;
    let trained = train_booster(&short, &settings(ROUNDS), &mut RecordingObserver::default());
    assert!(matches!(trained, Err(TrainingError::Booster(error)) if !error.to_string().is_empty()));
}
