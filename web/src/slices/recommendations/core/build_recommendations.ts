import type { training_hooks, training_params } from './xgboost_training';
import type { boosting_api } from './xgboost_api';
import { calculate_adjusted_score } from './adjusted_score';
import { rank_group_affinities } from './affinity_ranking';
import { rank_number_group_affinities } from './number_groups';
import type { group_affinity_ranking } from './affinity_ranking';
import type { user_score_range } from './user_score_range';
import { infer_automatic_user_score_range } from './user_score_range';
import { UNSCORED_SCORE } from './training_rows_constants';
import { build_training_input } from './training_matrix';
import type { trained_model } from './train_and_check';
import { with_trained_booster } from './train_and_check';
import { remap_scores_to_score_range } from './score_range_remap';
import type { recommendation_candidate } from './recommendation_records';
import { assign_recommendation_levels } from './recommendation_records';
import type { recommendation_entry_record, recommendation_summary_input } from './recommendation_record';
import { predict_pool } from './predict_pool';
import type { pool_work_stage } from './pool_statistics';
import { fit_pool_statistics } from './pool_statistics';
import { number_at } from './number_access';
import { calculate_nmae_percent } from './nmae_percent';
import type { media_score_modes } from './media_score_modes';
import { collect_media_score_modes } from './media_score_modes';
import type { feature_row } from './feature_row';
import { build_feature_row } from './feature_row';
import type { feature_media } from './feature_media';
import type { feature_encoder, algorithm_filter_choices } from './feature_encoder';
import type { affinity_key } from './cluster_keys';
import { fit_feature_encoder } from './feature_encoder';
import type { row_contents } from './encoder_contents';
import type { title_items_record } from './title_items_record';
import { decimal_season_year_of } from './decimal_season_year';
import { BUILD_STAGE_PREDICT_BATCHES, BUILD_STAGE_TRAIN_ROUNDS } from './build_recommendations_constants';
import { from_model_scale, model_scale_factor, to_model_scale } from './model_score_scale';

/** The stage a progress report belongs to: a stage of the pool statistics, the training rounds or the prediction batches. */
export type build_stage = pool_work_stage | typeof BUILD_STAGE_TRAIN_ROUNDS | typeof BUILD_STAGE_PREDICT_BATCHES;

/** Reports progress, and is asked whether to stop; the training rounds and the prediction batches stop when it says so, the pool statistics do not. */
export interface build_hooks {
  readonly is_cancelled: () => boolean;
  readonly on_progress: (stage: build_stage, fraction: number) => void;
}

/** The titles of one run: the pool to rank, the listed titles in list order with their raw scores (UNSCORED_SCORE when a title has no finite score), and the positions that train. */
export interface recommendation_build_input extends algorithm_filter_choices {
  readonly pool: readonly feature_media[];
  readonly params: training_params;
  readonly train_positions: readonly number[];
  readonly user_media: readonly feature_media[];
  readonly user_scores: readonly number[];
}

/** What a run gives: one record per pool title (in pool order), the summary of the run, the contents of every pool title (in pool order) and the affinity ranking of every content group and then of every number group. */
export interface recommendation_build {
  readonly records: readonly recommendation_entry_record[];
  readonly summary: recommendation_summary_input;
  readonly pool_contents: readonly row_contents[];
  readonly rankings: readonly group_affinity_ranking[];
  /** The items of every pool title per ranked group, in pool order. */
  readonly title_items: readonly title_items_record[];
}

interface ranking_context {
  readonly api: boosting_api;
  readonly input: recommendation_build_input;
  readonly encoder: feature_encoder;
  readonly score_range: user_score_range;
  readonly scored_user_values: readonly number[];
  /** On the model's scale, like the predictions for the training rows. */
  readonly training_labels: Float32Array;
  readonly scale_factor: number;
  readonly hooks: build_hooks;
}

function row_of_media(media: feature_media): feature_row {
  return build_feature_row(media, decimal_season_year_of(media));
}

export function is_scored_value(score: number): boolean {
  return Number.isFinite(score) && score > UNSCORED_SCORE;
}

export function adjusted_scores_of(pool: readonly feature_media[], predicted_scores: ArrayLike<number>, modes: media_score_modes): number[] {
  return pool.map((media, position) => {
    const predicted_score = number_at(predicted_scores, position);
    return Number.isFinite(predicted_score) ? calculate_adjusted_score(predicted_score, media, modes) : Number.NaN;
  });
}

export function user_score_by_media_id(input: Pick<recommendation_build_input, 'user_media' | 'user_scores'>): ReadonlyMap<number, number> {
  return new Map(input.user_media.map((media, position): [number, number] => [media.media_id, number_at(input.user_scores, position)]));
}

export function candidates_of(pool: readonly feature_media[], predicted_scores: readonly number[], adjusted_scores: readonly number[], listed_scores: ReadonlyMap<number, number>): recommendation_candidate[] {
  return pool.map((pool_media, position) => {
    const listed_score = listed_scores.get(pool_media.media_id);
    return {
      media_id: pool_media.media_id,
      predicted_score: number_at(predicted_scores, position),
      adjusted_score: number_at(adjusted_scores, position),
      user_score: listed_score !== undefined && is_scored_value(listed_score) ? listed_score : null,
    };
  });
}

export function summary_of(modes: media_score_modes, error_percent: number | null): recommendation_summary_input {
  return {
    weighted_score_mode: modes.weighted_score_mode,
    anime_popularity_mode: modes.popularity_mode_by_kind.anime,
    manga_popularity_mode: modes.popularity_mode_by_kind.manga,
    novel_popularity_mode: modes.popularity_mode_by_kind.novel,
    recommendation_error: error_percent,
  };
}

/** Predicts the pool with the trained booster and turns the predictions into records (old code: the end of buildRecommendations). */
function rank_pool(model: trained_model, context: ranking_context): recommendation_build {
  const { api, input, encoder, score_range, hooks } = context;
  const prediction = predict_pool(api, model.booster, encoder, input.pool.map(row_of_media), score_range.max, {
    is_cancelled: hooks.is_cancelled,
    on_batch: (done_rows, total_rows) => {
      hooks.on_progress(BUILD_STAGE_PREDICT_BATCHES, done_rows / total_rows);
    },
  });
  const modes = collect_media_score_modes(input.pool);
  const pool_scores = from_model_scale(prediction.scores, context.scale_factor);
  const model_range = { min: score_range.min * context.scale_factor, max: input.params.model_score_max };
  const predicted_scores = remap_scores_to_score_range(Array.from(pool_scores), score_range.max);
  const adjusted_scores = remap_scores_to_score_range(adjusted_scores_of(input.pool, pool_scores, modes), score_range.max);
  const candidates = candidates_of(input.pool, predicted_scores, adjusted_scores, user_score_by_media_id(input));
  const contribution_of_base = (base_name: string) => (key: affinity_key) => encoder.does_contribute(base_name, key);
  return {
    records: assign_recommendation_levels(candidates, context.scored_user_values),
    summary: summary_of(modes, calculate_nmae_percent(context.training_labels, model.training_predictions, model_range)),
    pool_contents: prediction.contents,
    title_items: prediction.title_items,
    rankings: [
      ...encoder.content_groups.map((group) => rank_group_affinities(group, score_range.max, contribution_of_base(group.base_name))),
      ...encoder.number_groups.map((group) => rank_number_group_affinities(group, score_range.max, contribution_of_base(group.cluster_base_name))),
    ],
  };
}

/**
 * Ranks the pool for one user: fits the pool statistics and the encoder, trains one booster on the training positions and predicts every pool title.
 * Gives null when the trained model has no split and so can only predict one value; the caller then runs the fallback.
 * Throws training_cancelled_error when is_cancelled says stop between two training rounds or two prediction batches.
 */
export function build_recommendations(api: boosting_api, input: recommendation_build_input, hooks: build_hooks): recommendation_build | null {
  const user_rows = input.user_media.map(row_of_media);
  const scored_user_values = input.user_scores.filter(is_scored_value);
  const score_range = infer_automatic_user_score_range(scored_user_values);
  const statistics = fit_pool_statistics(input.pool, row_of_media, (stage, fraction) => {
    hooks.on_progress(stage, fraction);
  });
  const encoder = fit_feature_encoder({ statistics, user_rows, user_scores: input.user_scores, train_positions: input.train_positions, score_maximum: score_range.max, excluded_features: input.excluded_features, value_choices: input.value_choices });
  const scale_factor = model_scale_factor(input.params.model_score_max, score_range.max);
  const training_data = build_training_input(encoder, user_rows, to_model_scale(input.user_scores, scale_factor), input.train_positions);
  const training_progress: training_hooks = {
    on_round: (done_rounds, total_rounds) => {
      hooks.on_progress(BUILD_STAGE_TRAIN_ROUNDS, done_rounds / total_rounds);
    },
    is_cancelled: hooks.is_cancelled,
  };
  return with_trained_booster(api, training_data, input.params, training_progress, (model) =>
    rank_pool(model, { api, input, encoder, score_range, scored_user_values, training_labels: training_data.labels, scale_factor, hooks }),
  );
}
