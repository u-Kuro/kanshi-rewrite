/** The factor that brings a score of the user's scale to the model's scale (1 when both end at the same score), so one set of booster options means the same for every score scale. */
export function model_scale_factor(model_score_max: number, user_score_max: number): number {
  return model_score_max / user_score_max;
}

export function to_model_scale(user_scores: readonly number[], factor: number): number[] {
  return user_scores.map((score) => score * factor);
}

export function from_model_scale(model_scores: Float64Array, factor: number): Float64Array {
  return model_scores.map((score) => score / factor);
}
