import { title_items_records_schema } from './title_items_record';
import { algorithm_feature_names_schema, algorithm_filter_records_schema } from '../../algorithm_filter';
import * as valibot from 'valibot';
import { define_rpc_method, finite_number_schema, integer_schema, text_keyed_schema } from '../../../kernel';
import { affinity_ranking_record_schema } from './affinity_ranking_record';
import type { recommendation_build } from './build_recommendations';
import { BUILD_STAGE_PREDICT_BATCHES, BUILD_STAGE_TRAIN_ROUNDS } from './build_recommendations_constants';
import { feature_media_schema } from './feature_media';
import { GENERAL_STAGE_RESCALE, GENERAL_STAGE_SCORES } from './general_fallback_constants';
import { POOL_WORK_STAGE_CLUSTERS, POOL_WORK_STAGE_KEYS, POOL_WORK_STAGE_ROWS } from './pool_statistics_constants';
import { recommendation_entry_records_schema, recommendation_summary_input_schema } from './recommendation_record';
import { BUILD_RECOMMENDATIONS_METHOD_NAME, RECOMMENDATION_PROGRESS_KIND } from './recommendation_rpc_constants';

const nullable_integer_schema = valibot.nullable(integer_schema);
const booster_option_value_schema = valibot.union([valibot.number(), valibot.string(), valibot.boolean()]);

export const training_params_schema = valibot.strictObject({
  num_round: valibot.pipe(integer_schema, valibot.minValue(1)),
  model_score_max: valibot.pipe(finite_number_schema, valibot.gtValue(0)),
  booster_options: valibot.record(valibot.string(), booster_option_value_schema),
});

const relation_edge_schema = valibot.strictObject({ relation_type: valibot.string(), related_media_id: nullable_integer_schema });

/** One list entry as the training selection sees it (training_entry); the score is finite, a title without a score carries the unscored sentinel. */
const training_entry_schema = valibot.strictObject({
  media_id: nullable_integer_schema,
  score: finite_number_schema,
  popularity: valibot.nullable(finite_number_schema),
  relation_edges: valibot.array(relation_edge_schema),
});

/** What the worker needs for one build: the pool, the listed titles with their scores, the training options and the entries the training rows are picked from. */
export const build_recommendations_request_schema = valibot.strictObject({
  pool: valibot.array(feature_media_schema),
  user_media: valibot.array(feature_media_schema),
  user_scores: valibot.array(finite_number_schema),
  params: training_params_schema,
  training_entries: valibot.array(training_entry_schema),
  excluded_features: algorithm_feature_names_schema,
  value_choices: algorithm_filter_records_schema,
});
export type build_recommendations_request = valibot.InferOutput<typeof build_recommendations_request_schema>;

const contents_by_group_schema = text_keyed_schema(text_keyed_schema(finite_number_schema));

const row_contents_schema = valibot.strictObject({
  favorite_contents: contents_by_group_schema,
  other_contents: contents_by_group_schema,
  disliked_contents: contents_by_group_schema,
});

export const recommendation_build_schema = valibot.strictObject({
  records: recommendation_entry_records_schema,
  summary: recommendation_summary_input_schema,
  pool_contents: valibot.array(row_contents_schema),
  rankings: affinity_ranking_record_schema,
  title_items: title_items_records_schema,
});

/** The one rpc method of the recommendation worker: a request in, the finished build out (the general fallback when the model has no split). */
export const build_recommendations_method = define_rpc_method<build_recommendations_request, recommendation_build>(
  BUILD_RECOMMENDATIONS_METHOD_NAME,
  build_recommendations_request_schema,
  recommendation_build_schema,
);

/** Every stage a progress message can name: the pool statistics, the training rounds, the prediction batches and the two stages of the general fallback. */
export const RECOMMENDATION_PROGRESS_STAGES = [
  POOL_WORK_STAGE_ROWS,
  POOL_WORK_STAGE_CLUSTERS,
  POOL_WORK_STAGE_KEYS,
  BUILD_STAGE_TRAIN_ROUNDS,
  BUILD_STAGE_PREDICT_BATCHES,
  GENERAL_STAGE_SCORES,
  GENERAL_STAGE_RESCALE,
] as const;

/** A one-way message from the worker: how far one stage of the build is. */
export const recommendation_progress_schema = valibot.strictObject({
  kind: valibot.literal(RECOMMENDATION_PROGRESS_KIND),
  stage: valibot.picklist(RECOMMENDATION_PROGRESS_STAGES),
  fraction: finite_number_schema,
});
export type recommendation_progress = valibot.InferOutput<typeof recommendation_progress_schema>;
