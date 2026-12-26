import * as valibot from 'valibot';
import { RECOMMENDATION_PROGRESS_KIND } from './recommendation_rpc_constants';
import { describe, expect, test } from 'vitest';
import { RECOMMENDATION_PROGRESS_STAGES, build_recommendations_method, recommendation_progress_schema } from './recommendation_rpc_contract';
import type { build_recommendations_request } from './recommendation_rpc_contract';
import type { recommendation_build } from './build_recommendations';
import { build_general_recommendations } from './general_fallback';
import { media_with, NOTHING_FILTERED } from './feature_row_test_support';
import { TEST_MODEL_SCORE_MAX } from './model_score_scale_test_support';

const FIRST_MEDIA_ID = 8101;
const LOW_WEIGHTED_SCORE = 60;
const MIDDLE_WEIGHTED_SCORE = 70;
const HIGH_WEIGHTED_SCORE = 80;
const POOL_WEIGHTED_SCORES = [LOW_WEIGHTED_SCORE, MIDDLE_WEIGHTED_SCORE, HIGH_WEIGHTED_SCORE];
const LISTED_SCORE = 90;
const LISTED_POPULARITY = 1000;
const ROUND_COUNT = 5;
const LEARNING_RATE = 0.3;
const HALF = 0.5;
const SAMPLE_CONTENT_VALUE = 80;

const build_request_schema = build_recommendations_method.request_schema;
const build_response_schema = build_recommendations_method.response_schema;

function request_fixture(): build_recommendations_request {
  const pool = POOL_WEIGHTED_SCORES.map((weighted_score, position) => media_with({ media_id: FIRST_MEDIA_ID + position, weighted_score }));
  return {
    pool,
    user_media: pool.slice(0, 1),
    user_scores: [LISTED_SCORE],
    params: { model_score_max: TEST_MODEL_SCORE_MAX, num_round: ROUND_COUNT, booster_options: { eta: LEARNING_RATE, objective: 'reg:squarederror', verbosity: 0 } },
    ...NOTHING_FILTERED,
    training_entries: [
      {
        media_id: FIRST_MEDIA_ID,
        score: LISTED_SCORE,
        popularity: LISTED_POPULARITY,
        relation_edges: [{ relation_type: 'SEQUEL', related_media_id: FIRST_MEDIA_ID + 1 }],
      },
    ],
  };
}

function progress_message(stage: string, fraction: number): unknown {
  return { kind: RECOMMENDATION_PROGRESS_KIND, stage, fraction };
}

function accepts(schema: valibot.GenericSchema, checked_candidate: unknown): boolean {
  return valibot.is(schema, checked_candidate);
}

function general_build_of_fixture(): recommendation_build {
  const { pool, user_media, user_scores } = request_fixture();
  return build_general_recommendations({ pool, user_media, user_scores }, { on_progress: () => undefined });
}

function contents_with_genre_value(genre_value: number): recommendation_build['pool_contents'][number] {
  return { favorite_contents: { genres: { action_genre: genre_value } }, other_contents: {}, disliked_contents: {} };
}

describe('the recommendation worker contract', () => {
  test('accepts a request that went through a structured clone unchanged', () => {
    const request = request_fixture();
    expect(valibot.parse(build_request_schema, structuredClone(request))).toEqual(request);
  });

  test('rejects a score that is not finite and a field it does not know', () => {
    const request = request_fixture();
    expect(accepts(build_request_schema, { ...request, user_scores: [Number.NaN] })).toBe(false);
    expect(accepts(build_request_schema, { ...request, extra_field: true })).toBe(false);
  });

  test('accepts the general fallback result as a response', () => {
    const general_build = general_build_of_fixture();
    expect(valibot.parse(build_response_schema, structuredClone(general_build))).toEqual(general_build);
  });

  test('accepts contents per group and rejects a content value that is not finite', () => {
    const general_build = general_build_of_fixture();
    const valid_contents = contents_with_genre_value(SAMPLE_CONTENT_VALUE);
    const broken_contents = contents_with_genre_value(Number.NaN);
    expect(accepts(build_response_schema, { ...general_build, pool_contents: [valid_contents] })).toBe(true);
    const rejected_by_response_schema = accepts(build_response_schema, { ...general_build, pool_contents: [broken_contents] });
    expect(rejected_by_response_schema).toBe(false);
  });

  test('accepts every progress stage and rejects an unknown one or a fraction that is not finite', () => {
    for (const stage of RECOMMENDATION_PROGRESS_STAGES) {
      expect(accepts(recommendation_progress_schema, progress_message(stage, HALF))).toBe(true);
    }
    expect(accepts(recommendation_progress_schema, progress_message('unknown_stage', HALF))).toBe(false);
    const unmeasurable_message = progress_message(RECOMMENDATION_PROGRESS_STAGES[0], Number.NaN);
    expect(accepts(recommendation_progress_schema, unmeasurable_message)).toBe(false);
  });
});
