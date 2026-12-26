import * as valibot from 'valibot';
import { bind_rpc_handler } from '../../../kernel';
import type { message_transport, rpc_handler_entry } from '../../../kernel';
import { build_recommendations } from '../core/build_recommendations';
import type { recommendation_build } from '../core/build_recommendations';
import { build_general_recommendations } from '../core/general_fallback';
import { RECOMMENDATION_PROGRESS_KIND } from '../core/recommendation_rpc_constants';
import { build_recommendations_method } from '../core/recommendation_rpc_contract';
import type { build_recommendations_request, recommendation_progress } from '../core/recommendation_rpc_contract';
import { minimum_training_rows, select_training_rows } from '../core/training_rows';
import type { booster_options, boosting_api } from '../core/xgboost_api';
import { BOOSTER_OPTION_MIN_CHILD_WEIGHT, BOOSTER_OPTION_SUBSAMPLE } from './recommendation_rpc_handlers_constants';

/** Loads the boosting library; it is called only when a model is trained, so the general fallback never loads it. */
export type boosting_api_loader = () => Promise<boosting_api>;

type progress_reporter = (stage: recommendation_progress['stage'], fraction: number) => void;

/** A booster option as a number; an option that is missing or not a number is NaN, which the row minimum treats as unset. */
function number_option_of(options: booster_options, option_name: string): number {
  const option_value = options[option_name];
  return valibot.is(valibot.number(), option_value) ? option_value : Number.NaN;
}

/** The worker never stops a run on its own (D109), so a stop request is always answered with no. */
function never_cancelled(): boolean {
  return false;
}

function create_progress_reporter(transport: message_transport): progress_reporter {
  return (stage, fraction) => {
    const progress: recommendation_progress = { kind: RECOMMENDATION_PROGRESS_KIND, stage, fraction };
    transport.post_message(progress);
  };
}

async function build_for_request(
  transport: message_transport,
  load_api: boosting_api_loader,
  request: build_recommendations_request,
): Promise<recommendation_build> {
  const on_progress = create_progress_reporter(transport);
  const { pool, user_media, user_scores, params, training_entries, excluded_features, value_choices } = request;
  const minimum_rows = minimum_training_rows({
    min_child_weight: number_option_of(params.booster_options, BOOSTER_OPTION_MIN_CHILD_WEIGHT),
    subsample: number_option_of(params.booster_options, BOOSTER_OPTION_SUBSAMPLE),
  });
  const train_positions = select_training_rows(training_entries, minimum_rows);
  const trained_build =
    train_positions === null
      ? null
      : build_recommendations(await load_api(), { pool, params, train_positions, user_media, user_scores, excluded_features, value_choices }, { is_cancelled: never_cancelled, on_progress });
  return trained_build ?? build_general_recommendations({ pool, user_media, user_scores }, { on_progress });
}

/** The recommendation methods of the worker: a model run when enough listed rows can train, the general ranking otherwise; progress is posted on the transport. */
export function create_recommendation_rpc_handlers(transport: message_transport, load_api: boosting_api_loader): readonly rpc_handler_entry[] {
  return [bind_rpc_handler(build_recommendations_method, (request) => build_for_request(transport, load_api, request))];
}
