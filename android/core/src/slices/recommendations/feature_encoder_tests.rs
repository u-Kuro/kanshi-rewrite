use super::encoder_test_support::{MAXIMUM_SCORE, USER_SCORES, pool, with_fitted_encoder};
use super::feature_encoder::{EncoderFitInput, fit_list_evidence};
use super::feature_media_test_support::row_of;
use super::feature_row::FeatureRow;
use super::pool_statistics::fit_pool_statistics;

#[test]
fn a_fitted_encoder_prefers_the_genre_of_the_high_scores() {
    with_fitted_encoder(|encoder, user_rows| {
        let names = &encoder.layout().feature_names;
        let position = names.iter().position(|name| name == "genres_mean_affinity").unwrap();
        let affinity = |row| {
            let mut target = vec![f64::NAN; names.len()];
            encoder.encode_row(row, &mut target);
            target[position]
        };
        assert!(affinity(&user_rows[0]) > affinity(&user_rows[2]));
        assert_eq!(encoder.items_of_row(&user_rows[0]).media_id, user_rows[0].media_id);
        assert!(
            encoder
                .contents_of_row(&user_rows[0], MAXIMUM_SCORE)
                .iter()
                .any(|item| item.key == "Action" && item.value > 0.0)
        );
    });
}

#[test]
fn only_the_training_scores_reach_the_evidence() {
    let pool = pool();
    let statistics = fit_pool_statistics(&pool, row_of, |_, _| {}).unwrap();
    let user_rows: Vec<FeatureRow<'_>> = pool.iter().map(row_of).collect();
    let evidence = fit_list_evidence(EncoderFitInput {
        statistics: &statistics,
        user_rows: &user_rows,
        user_scores: &USER_SCORES,
        train_positions: &[0, 2],
        score_maximum: MAXIMUM_SCORE,
    });
    assert_eq!(evidence.fitted.iter().filter(|&&is_fitted| is_fitted).count(), 2);
}
