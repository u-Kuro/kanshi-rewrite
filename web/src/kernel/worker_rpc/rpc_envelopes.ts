import * as valibot from 'valibot';
import { integer_schema } from '../contracts/contract_primitives';

export const RPC_REQUEST_KIND = 'rpc-request';
export const RPC_RESPONSE_KIND = 'rpc-response';
export const RPC_ERROR_KIND = 'rpc-error';

const request_id_schema = valibot.pipe(integer_schema, valibot.minValue(0));

export const rpc_request_schema = valibot.object({
  kind: valibot.literal(RPC_REQUEST_KIND),
  request_id: request_id_schema,
  method: valibot.string(),
  payload: valibot.unknown(),
});

export const rpc_response_schema = valibot.object({
  kind: valibot.literal(RPC_RESPONSE_KIND),
  request_id: request_id_schema,
  payload: valibot.unknown(),
});

export const rpc_error_schema = valibot.object({
  kind: valibot.literal(RPC_ERROR_KIND),
  request_id: request_id_schema,
  message: valibot.string(),
});

export const rpc_reply_schema = valibot.variant('kind', [rpc_response_schema, rpc_error_schema]);
