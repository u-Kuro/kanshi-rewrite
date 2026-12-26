import * as valibot from 'valibot';
import { create_port_transport, create_rpc_caller, serve_rpc, type message_transport, type rpc_handler_entry } from '../../../kernel';
import type { recommendation_build } from '../core/build_recommendations';
import { BUILD_STAGE_TRAIN_ROUNDS } from '../core/build_recommendations_constants';
import { CONTENT_BASES } from '../core/feature_encoder_constants';
import { media_with, NOTHING_FILTERED } from '../core/feature_row_test_support';
import { build_general_recommendations } from '../core/general_fallback';
import { build_recommendations_method, recommendation_build_schema, recommendation_progress_schema } from '../core/recommendation_rpc_contract';
import type { build_recommendations_request } from '../core/recommendation_rpc_contract';
import { minimum_training_rows } from '../core/training_rows';
import { NO_CHILD_INDEX } from '../core/xgboost_constants';
import type { boosting_api } from '../core/xgboost_api';
import { create_fake_boosting, model_json_of } from '../core/xgboost_test_support';
import type { fake_boosting } from '../core/xgboost_test_support';
import { describe, expect, test } from 'vitest';
import { create_recommendation_rpc_handlers } from './recommendation_rpc_handlers';
import { BOOSTER_OPTION_MIN_CHILD_WEIGHT, BOOSTER_OPTION_SUBSAMPLE } from './recommendation_rpc_handlers_constants';
import { TEST_MODEL_SCORE_MAX } from '../core/model_score_scale_test_support';

const FIRST_MEDIA_ID = 9101;
const BASE_LISTED_SCORE = 60;
const LISTED_SCORE_STEP = 5;
const LISTED_SCORE_LEVELS = 4;
const LISTED_POPULARITY = 1000;
const ROUND_COUNT = 3;
const SMALLEST_CHILD_WEIGHT = 1;
const LARGE_CHILD_WEIGHT = 50;
const FULL_SAMPLE_RATE = 1;
const TOO_FEW_ROWS = 1;
const NOT_A_NUMBER_OPTION = 'not a number';
const MISSING_HANDLER_MESSAGE = 'The build handler is missing';
const NUMERIC_OPTIONS = { [BOOSTER_OPTION_MIN_CHILD_WEIGHT]: SMALLEST_CHILD_WEIGHT, [BOOSTER_OPTION_SUBSAMPLE]: FULL_SAMPLE_RATE };
const LARGE_WEIGHT_OPTIONS = { ...NUMERIC_OPTIONS, [BOOSTER_OPTION_MIN_CHILD_WEIGHT]: LARGE_CHILD_WEIGHT };
const NON_NUMERIC_OPTIONS = { [BOOSTER_OPTION_MIN_CHILD_WEIGHT]: NOT_A_NUMBER_OPTION, [BOOSTER_OPTION_SUBSAMPLE]: NOT_A_NUMBER_OPTION };
const SMALLEST_ROW_MINIMUM = minimum_training_rows({ min_child_weight: SMALLEST_CHILD_WEIGHT, subsample: FULL_SAMPLE_RATE });
const UNSET_ROW_MINIMUM = minimum_training_rows({ min_child_weight: Number.NaN, subsample: Number.NaN });
const NO_SPLIT_MODEL_JSON = model_json_of([[NO_CHILD_INDEX]]);

type request_booster_options = build_recommendations_request['params']['booster_options'];

interface handler_harness {
  readonly fake: fake_boosting;
  readonly loaded_apis: boosting_api[];
  readonly posted_messages: unknown[];
  readonly handle: (payload: unknown) => Promise<unknown>;
}

interface handled_request {
  readonly harness: handler_harness;
  readonly request: build_recommendations_request;
  readonly response: unknown;
}

function build_handler_of(entries: readonly rpc_handler_entry[]): rpc_handler_entry {
  const entry = entries.find((candidate) => candidate.method_name === build_recommendations_method.name);
  if (entry === undefined) {
    throw new Error(MISSING_HANDLER_MESSAGE);
  }
  return entry;
}

function create_harness(model_json?: string): handler_harness {
  const fake = create_fake_boosting(null, model_json);
  const loaded_apis: boosting_api[] = [];
  const posted_messages: unknown[] = [];
  const transport: message_transport = {
    post_message: (message: unknown): void => {
      posted_messages.push(message);
    },
    subscribe: (): (() => void) => (): void => undefined,
  };
  const load_api = (): Promise<boosting_api> => {
    loaded_apis.push(fake.api);
    return Promise.resolve(fake.api);
  };
  return { fake, loaded_apis, posted_messages, handle: build_handler_of(create_recommendation_rpc_handlers(transport, load_api)).handle_raw };
}

function positions_up_to(count: number): number[] {
  return Array.from(new Array<number>(count).keys());
}

function score_at(position: number): number {
  return BASE_LISTED_SCORE + (position % LISTED_SCORE_LEVELS) * LISTED_SCORE_STEP;
}

function request_with(listed_row_count: number, booster_options: request_booster_options): build_recommendations_request {
  const pool = positions_up_to(listed_row_count + 1).map((position) => media_with({ media_id: FIRST_MEDIA_ID + position }));
  const listed_positions = positions_up_to(listed_row_count);
  return {
    pool,
    user_media: pool.slice(0, listed_row_count),
    user_scores: listed_positions.map(score_at),
    params: { model_score_max: TEST_MODEL_SCORE_MAX, num_round: ROUND_COUNT, booster_options },
    ...NOTHING_FILTERED,
    training_entries: listed_positions.map((position) => ({
      media_id: FIRST_MEDIA_ID + position,
      score: score_at(position),
      popularity: LISTED_POPULARITY,
      relation_edges: [],
    })),
  };
}

async function handle_request_with(
  listed_row_count: number,
  booster_options: request_booster_options,
  model_json?: string,
): Promise<handled_request> {
  const harness = create_harness(model_json);
  const request = request_with(listed_row_count, booster_options);
  return { harness, request, response: await harness.handle(request) };
}

function general_build_of(request: build_recommendations_request): recommendation_build {
  const general_input = { pool: request.pool, user_media: request.user_media, user_scores: request.user_scores };
  return build_general_recommendations(general_input, { on_progress: () => undefined });
}

function expect_response_is_general_build(response: unknown, request: build_recommendations_request): void {
  expect(response).toEqual(general_build_of(request));
}

function progress_stages_of(messages: readonly unknown[]): readonly string[] {
  return messages.map((message) => valibot.parse(recommendation_progress_schema, message).stage);
}

function expect_loaded_api_count(harness: handler_harness, expected_count: number): void {
  expect(harness.loaded_apis).toHaveLength(expected_count);
}

describe('recommendation rpc handlers', () => {
  test('answers with the general recommendations when too few rows are listed to train', async () => {
    const { harness, request, response } = await handle_request_with(TOO_FEW_ROWS, NUMERIC_OPTIONS);
    expect_response_is_general_build(response, request);
    expect_loaded_api_count(harness, 0);
    expect(harness.fake.booster_params).toHaveLength(0);
  });

  test('answers with the general recommendations when the trained model has no split', async () => {
    const { response, harness, request } = await handle_request_with(SMALLEST_ROW_MINIMUM, NUMERIC_OPTIONS, NO_SPLIT_MODEL_JSON);
    expect_loaded_api_count(harness, 1);
    expect_response_is_general_build(response, request);
  });

  test('trains with the loaded boosting api when enough rows are listed', async () => {
    const { request, response, harness } = await handle_request_with(SMALLEST_ROW_MINIMUM, NUMERIC_OPTIONS);
    expect_loaded_api_count(harness, 1);
    expect(harness.fake.booster_params).toHaveLength(1);
    const trained_build = valibot.parse(recommendation_build_schema, response);
    expect(trained_build.records).toHaveLength(request.pool.length);
    expect(trained_build.rankings.map((ranking) => ranking.group_name)).toEqual(Object.keys(CONTENT_BASES));
    expect(progress_stages_of(harness.posted_messages)).toContain(BUILD_STAGE_TRAIN_ROUNDS);
  });

  test('treats booster options that are not numbers as unset', async () => {
    const { harness } = await handle_request_with(UNSET_ROW_MINIMUM, NON_NUMERIC_OPTIONS);
    expect_loaded_api_count(harness, 1);
  });

  test('raises the row minimum with the child weight option and falls back below it', async () => {
    const { harness } = await handle_request_with(SMALLEST_ROW_MINIMUM, LARGE_WEIGHT_OPTIONS);
    expect_loaded_api_count(harness, 0);
    expect(progress_stages_of(harness.posted_messages)).not.toContain(BUILD_STAGE_TRAIN_ROUNDS);
  });

  test('rejects a request that breaks the contract before loading anything', async () => {
    const harness = create_harness();
    await expect(harness.handle({ pool: [] })).rejects.toThrow();
    expect_loaded_api_count(harness, 0);
  });

  test('answers a call through a transport pair while progress messages pass the caller', async () => {
    const channel = new MessageChannel();
    const server_transport = create_port_transport(channel.port2);
    const client_transport = create_port_transport(channel.port1);
    const fake = create_fake_boosting();
    serve_rpc(server_transport, create_recommendation_rpc_handlers(server_transport, () => Promise.resolve(fake.api)));
    const progress_stages: string[] = [];
    client_transport.subscribe((message) => {
      if (valibot.is(recommendation_progress_schema, message)) {
        progress_stages.push(message.stage);
      }
    });
    channel.port2.start();
    channel.port1.start();
    const request = request_with(SMALLEST_ROW_MINIMUM, NUMERIC_OPTIONS);
    const response = await create_rpc_caller(client_transport).call(build_recommendations_method, request);
    channel.port1.close();
    channel.port2.close();
    expect(progress_stages).toContain(BUILD_STAGE_TRAIN_ROUNDS);
    expect(response.records).toHaveLength(request.pool.length);
  });
});
