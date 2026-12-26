import { media_with, NOTHING_FILTERED } from '../core/feature_row_test_support';
import type { build_recommendations_request } from '../core/recommendation_rpc_contract';
import type { boosting_api } from '../core/xgboost_api';
import { BOOSTER_OPTION_MIN_CHILD_WEIGHT, BOOSTER_OPTION_SUBSAMPLE } from './recommendation_rpc_handlers_constants';
import { serve_recommendation_worker } from './recommendations_worker_module';
import { TEST_MODEL_SCORE_MAX } from '../core/model_score_scale_test_support';

const FIRST_LISTED_MEDIA_ID = 8801;
const UNLISTED_MEDIA_ID = 8802;
const LISTED_SCORE_POINTS = 73;
const LISTED_POPULARITY_COUNT = 2500;
const ROUND_TOTAL = 14;
const ONE_ROW_WEIGHT = 1;
const WHOLE_SAMPLE = 1;
const LOAD_REFUSED_MESSAGE = 'The boosting library must not load for a general build';

export interface channel_serving {
  readonly caller_port: MessagePort;
  readonly loaded_api_count: () => number;
}

export function one_listed_row_request(): build_recommendations_request {
  const listed_media = media_with({ media_id: FIRST_LISTED_MEDIA_ID });
  const unlisted_media = media_with({ media_id: UNLISTED_MEDIA_ID });
  return {
    pool: [listed_media, unlisted_media],
    user_media: [listed_media],
    user_scores: [LISTED_SCORE_POINTS],
    params: {
      model_score_max: TEST_MODEL_SCORE_MAX,
      num_round: ROUND_TOTAL,
      booster_options: { [BOOSTER_OPTION_MIN_CHILD_WEIGHT]: ONE_ROW_WEIGHT, [BOOSTER_OPTION_SUBSAMPLE]: WHOLE_SAMPLE },
    },
    ...NOTHING_FILTERED,
    training_entries: [{ media_id: FIRST_LISTED_MEDIA_ID, score: LISTED_SCORE_POINTS, popularity: LISTED_POPULARITY_COUNT, relation_edges: [] }],
  };
}

/** Serves the worker module on one port of a channel and hands out the other port, as a page holds its worker. */
export function serve_on_channel(): channel_serving {
  const { port1: caller_port, port2: worker_port } = new MessageChannel();
  caller_port.start();
  worker_port.start();
  let loaded_api_total = 0;
  const refuse_to_load = (): Promise<boosting_api> => {
    loaded_api_total += 1;
    return Promise.reject(new Error(LOAD_REFUSED_MESSAGE));
  };
  serve_recommendation_worker(worker_port, refuse_to_load);
  return { caller_port, loaded_api_count: (): number => loaded_api_total };
}
