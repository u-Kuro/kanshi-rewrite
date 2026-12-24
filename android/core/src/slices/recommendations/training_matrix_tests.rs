use super::feature_media_test_support::{base_media, row_of};
use super::feature_row::FeatureRow;
use super::training_matrix::{RowValueEncoder, TrainingInput, build_training_input};

/// Writes the position of the row among `rows`, then a cell without a value.
struct PositionEncoder<'rows, 'media> {
    rows: &'rows [FeatureRow<'media>],
}

impl RowValueEncoder for PositionEncoder<'_, '_> {
    fn feature_count(&self) -> usize {
        2
    }

    fn encode_values(&self, row: &FeatureRow<'_>, target: &mut [f64]) {
        let position = self.rows.iter().position(|own| std::ptr::addr_eq(own, row));
        let position = position.and_then(|position| u32::try_from(position).ok());
        target.copy_from_slice(&[position.map_or(f64::NAN, f64::from), f64::NAN]);
    }
}

#[test]
#[expect(clippy::float_cmp, reason = "the positions are exact whole numbers")]
fn takes_the_rows_and_scores_of_the_training_positions_in_their_order() {
    let media = base_media();
    let rows = [row_of(&media), row_of(&media), row_of(&media)];
    let encoder = PositionEncoder { rows: &rows };
    let input = build_training_input(&encoder, &rows, &[6.0, 7.0, 8.0], &[2, 0]);
    let TrainingInput {
        feature_values,
        labels,
        row_count,
        column_count,
    } = input.expect("every position is listed");
    assert_eq!((row_count, column_count), (2, 2));
    assert_eq!(labels, [8.0, 6.0]);
    assert_eq!(feature_values.len(), row_count * column_count);
    assert_eq!([feature_values[0], feature_values[2]], [2.0, 0.0]);
    assert!(feature_values[1].is_nan() && feature_values[3].is_nan());
    assert_eq!(build_training_input(&encoder, &rows, &[6.0], &[1]), None);
}
