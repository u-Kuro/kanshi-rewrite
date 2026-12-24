import type { feature_media } from './feature_media';
import type { recommendation_build, recommendation_build_input } from './build_recommendations';
import { candidates_of, is_scored_value, summary_of, user_score_by_media_id, adjusted_scores_of } from './build_recommendations';
import { GENERAL_STAGE_RESCALE, GENERAL_STAGE_SCORES } from './general_fallback_constants';
import { collect_media_score_modes } from './media_score_modes';
import { mean_or_zero } from './mean_or_zero';
import { assign_recommendation_levels } from './recommendation_records';
import type { finite_extent } from './score_range_remap';
import { finite_extent_of } from './score_range_remap';
import { SCORE_FLOOR } from './score_floor_constants';
import { SCORE_SCALE_LARGEST_MAXIMUM } from './user_score_range_constants';

/** The stage a general run reports: the general score of each pool title, then the rescale of all scores. */
export type general_stage = typeof GENERAL_STAGE_SCORES | typeof GENERAL_STAGE_RESCALE;

/** Reports progress as a stage and the fraction of it that is done. The general run is one quick pass and, like the old code, has no stop request. */
export interface general_hooks {
  readonly on_progress: (stage: general_stage, fraction: number) => void;
}

/** What a run without a personal model needs: the pool and the listed titles with their raw scores (nothing trains, so there are no train positions and no params). */
export type general_input = Pick<recommendation_build_input, 'pool' | 'user_media' | 'user_scores'>;

type general_media = Pick<feature_media, 'weighted_score' | 'favourites' | 'popularity'>;

function is_positive(candidate: number | null): candidate is number {
  return candidate !== null && candidate > 0;
}

/** The score of a title from its AniList weighted score and how many of its viewers favourited it (the old calculateGeneralScore): the AniList weighted score times the share of favourites in the popularity, at most 1. A title without a usable AniList weighted score, favourites or popularity gets the score floor. */
export function calculate_general_score(media: general_media): number {
  const { weighted_score, favourites, popularity } = media;
  if (!is_positive(weighted_score) || !is_positive(favourites) || !is_positive(popularity)) {
    return SCORE_FLOOR;
  }
  const general_score = (Math.min(favourites, popularity) / popularity) * weighted_score;
  return Number.isFinite(general_score) && general_score > 0 ? general_score : SCORE_FLOOR;
}

function mean_and_deviation_of(values: readonly number[]): { readonly mean_value: number; readonly deviation: number } {
  const mean_value = mean_or_zero(values);
  const deviation = Math.sqrt(mean_or_zero(values.map((value) => (value - mean_value) * (value - mean_value))));
  return { mean_value, deviation };
}

/** The range every general score is mapped onto (the old rescaleScores): from the mean of the pool AniList weighted scores, a deviation down to a deviation up, kept inside the score floor and the largest score scale. */
function target_span_of(pool_weighted_scores: readonly number[]): finite_extent {
  const { mean_value, deviation } = mean_and_deviation_of(pool_weighted_scores);
  const highest = Math.min(Math.max(SCORE_SCALE_LARGEST_MAXIMUM - deviation, mean_value + deviation), SCORE_SCALE_LARGEST_MAXIMUM);
  const lowest = Math.max(Math.min(deviation, mean_value - deviation), SCORE_FLOOR);
  return { lowest, highest };
}

/** Moves a value from the source span onto the target span (the old mapValue); an empty source span gives the middle of the target span. */
function map_value(value: number, source: finite_extent, target: finite_extent): number {
  if (source.highest === source.lowest) {
    return mean_or_zero([target.lowest, target.highest]);
  }
  return ((value - source.lowest) * (target.highest - target.lowest)) / (source.highest - source.lowest) + target.lowest;
}

function rescaled(values: readonly number[], target: finite_extent): number[] {
  const source = finite_extent_of(values);
  return values.map((value) => map_value(value, source, target));
}

/**
 * Ranks the pool without a personal model (the old runGeneralRecommendations): every title gets its general score and the adjusted score of it, both are mapped onto the range of the pool AniList weighted scores, and the records carry the levels.
 * No titles are encoded here, so pool_contents and rankings are empty, and recommendation_error is null because no model was trained.
 */
export function build_general_recommendations(input: general_input, hooks: general_hooks): recommendation_build {
  const modes = collect_media_score_modes(input.pool);
  const general_scores = input.pool.map((media, position) => {
    hooks.on_progress(GENERAL_STAGE_SCORES, position / input.pool.length);
    return calculate_general_score(media);
  });
  hooks.on_progress(GENERAL_STAGE_SCORES, 1);
  const target = target_span_of(input.pool.map((media) => media.weighted_score).filter(is_positive));
  const candidates = candidates_of(
    input.pool,
    rescaled(general_scores, target),
    rescaled(adjusted_scores_of(input.pool, general_scores, modes), target),
    user_score_by_media_id(input),
  );
  hooks.on_progress(GENERAL_STAGE_RESCALE, 1);
  return {
    records: assign_recommendation_levels(candidates, input.user_scores.filter(is_scored_value)),
    summary: summary_of(modes, null),
    pool_contents: [],
    rankings: [],
    title_items: [],
  };
}
