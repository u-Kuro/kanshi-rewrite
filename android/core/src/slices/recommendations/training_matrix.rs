//! The matrix and labels the booster trains on, as `training_matrix.ts`.
use super::feature_encoder::FeatureEncoder;
use super::feature_row::FeatureRow;

/// The part of the fitted encoder the matrix needs.
pub trait RowValueEncoder {
    fn feature_count(&self) -> usize;
    /// Writes every slot of `target`, which has `feature_count` of them.
    fn encode_values(&self, row: &FeatureRow<'_>, target: &mut [f64]);
}

impl RowValueEncoder for FeatureEncoder<'_, '_> {
    fn feature_count(&self) -> usize {
        self.layout().feature_names.len()
    }

    fn encode_values(&self, row: &FeatureRow<'_>, target: &mut [f64]) {
        self.encode_row(row, target);
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct TrainingInput {
    /// Row by row; a cell without a value is NaN.
    pub feature_values: Vec<f32>,
    pub labels: Vec<f32>,
    pub row_count: usize,
    pub column_count: usize,
}

#[expect(clippy::cast_possible_truncation, reason = "the booster takes 32 bit floats")]
const fn narrowed(value: f64) -> f32 {
    value as f32
}

#[must_use]
pub fn encode_rows<'row, 'media: 'row>(
    encoder: &impl RowValueEncoder,
    rows: impl IntoIterator<Item = &'row FeatureRow<'media>>,
) -> Vec<f32> {
    let mut encoded_row = vec![0.0; encoder.feature_count()];
    let mut feature_values = Vec::new();
    for row in rows {
        encoder.encode_values(row, &mut encoded_row);
        feature_values.extend(encoded_row.iter().copied().map(narrowed));
    }
    feature_values
}

/// The listed titles at the training positions, in that order; the labels are the raw scores.
/// None when a position has no row or no score.
#[must_use]
pub fn build_training_input(
    encoder: &impl RowValueEncoder,
    user_rows: &[FeatureRow<'_>],
    user_scores: &[f64],
    train_positions: &[usize],
) -> Option<TrainingInput> {
    let training_rows = train_positions
        .iter()
        .map(|&position| user_rows.get(position))
        .collect::<Option<Vec<_>>>()?;
    let labels = train_positions
        .iter()
        .map(|&position| user_scores.get(position).copied().map(narrowed))
        .collect::<Option<Vec<_>>>()?;
    Some(TrainingInput {
        row_count: training_rows.len(),
        column_count: encoder.feature_count(),
        feature_values: encode_rows(encoder, training_rows),
        labels,
    })
}
