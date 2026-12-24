import * as valibot from 'valibot';
import { define_rpc_method } from '../worker_rpc/rpc_method';
import {
  HEADER_RATE_LIMIT_LIMIT,
  HEADER_RATE_LIMIT_REMAINING,
  HEADER_RATE_LIMIT_RESET,
  HEADER_RETRY_AFTER,
} from './anilist_rate_limit_constants';
import { safe_integer_schema } from '../contracts/contract_primitives';

export const RPC_METHOD_NAME_WAIT_FOR_TURN = 'rate_limit.wait_for_turn';
export const RPC_METHOD_NAME_NOTE_RESPONSE = 'rate_limit.note_response';

/** The only headers the limiter reads, so they are the only ones that cross to the limiter owner. */
export const RATE_LIMIT_FORWARDED_HEADER_NAMES: readonly string[] = [
  HEADER_RATE_LIMIT_LIMIT,
  HEADER_RATE_LIMIT_REMAINING,
  HEADER_RATE_LIMIT_RESET,
  HEADER_RETRY_AFTER,
];

const empty_message_schema = valibot.strictObject({});
const header_pair_schema = valibot.tuple([valibot.string(), valibot.string()]);
const note_response_request_schema = valibot.strictObject({
  status: safe_integer_schema,
  header_pairs: valibot.array(header_pair_schema),
});

export type empty_message = Readonly<Record<string, never>>;
export type header_pair = valibot.InferOutput<typeof header_pair_schema>;

export const EMPTY_MESSAGE: empty_message = {};

export const wait_for_turn_method = define_rpc_method(
  RPC_METHOD_NAME_WAIT_FOR_TURN,
  empty_message_schema,
  empty_message_schema,
);
export const note_response_method = define_rpc_method(
  RPC_METHOD_NAME_NOTE_RESPONSE,
  note_response_request_schema,
  empty_message_schema,
);
