import { type media_score_modes, popularity_threshold_for_format, positive_finite_or_null, type score_modes_source } from './media_score_modes';
import { SCORE_FLOOR } from './score_floor_constants';

/** The value scaled by observed / reference when observed is below reference and the value is above zero, else the value itself; null when the observed number or the reference is missing (the step both weights of the old calculateWeightedScore share). */
function scale_when_below_reference(value: number, observed: number | null, reference: number | null): number | null {
  if (observed === null || reference === null) {
    return null;
  }
  return observed < reference && value > 0 ? value * (observed / reference) : value;
}

/** A score made smaller for a media whose AniList weighted score or popularity is below the pool's mode, never below SCORE_FLOOR; when neither can be used the result is the floor (the old calculateWeightedScore). */
export function calculate_adjusted_score(score: number, media: score_modes_source, modes: media_score_modes): number {
  const weighted_score = positive_finite_or_null(media.weighted_score);
  const weighted_score_mode = positive_finite_or_null(modes.weighted_score_mode);
  const popularity = positive_finite_or_null(media.popularity);
  const popularity_threshold = positive_finite_or_null(popularity_threshold_for_format(media.format, modes));
  const weighted_score_adjusted = scale_when_below_reference(score, weighted_score, weighted_score_mode);
  const popularity_adjusted = scale_when_below_reference(weighted_score_adjusted ?? score, popularity, popularity_threshold);
  const adjusted = popularity_adjusted ?? weighted_score_adjusted;
  return adjusted !== null && Number.isFinite(adjusted) && adjusted > 0 ? adjusted : SCORE_FLOOR;
}
