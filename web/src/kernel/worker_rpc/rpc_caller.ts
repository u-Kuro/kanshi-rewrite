import * as valibot from 'valibot';
import type { message_transport } from './message_transport';
import { RPC_ERROR_KIND, RPC_REQUEST_KIND, rpc_reply_schema } from './rpc_envelopes';
import type { rpc_method_contract } from './rpc_method';

interface pending_call {
  readonly resolve: (payload: unknown) => void;
  readonly reject: (reason: unknown) => void;
}

export interface rpc_caller {
  call<call_request, call_response>(
    method: rpc_method_contract<call_request, call_response>,
    request: call_request,
  ): Promise<call_response>;
}

const FIRST_REQUEST_ID = 0;

export function create_rpc_caller(transport: message_transport): rpc_caller {
  let next_request_id = FIRST_REQUEST_ID;
  const pending_calls = new Map<number, pending_call>();

  transport.subscribe((incoming: unknown): void => {
    const reply = valibot.safeParse(rpc_reply_schema, incoming);
    if (!reply.success) {
      return;
    }
    const pending = pending_calls.get(reply.output.request_id);
    if (pending === undefined) {
      return;
    }
    pending_calls.delete(reply.output.request_id);
    if (reply.output.kind === RPC_ERROR_KIND) {
      pending.reject(new Error(reply.output.message));
    } else {
      pending.resolve(reply.output.payload);
    }
  });

  return {
    call: <input_payload, output_payload>(
      method: rpc_method_contract<input_payload, output_payload>,
      request: input_payload,
    ): Promise<output_payload> =>
      new Promise<output_payload>((resolve, reject) => {
        const request_id = next_request_id;
        next_request_id += 1;
        transport.post_message({
          kind: RPC_REQUEST_KIND,
          request_id,
          method: method.name,
          payload: valibot.parse(method.request_schema, request),
        });
        pending_calls.set(request_id, {
          resolve: (payload: unknown): void => {
            const parsed = valibot.safeParse(method.response_schema, payload);
            if (parsed.success) {
              resolve(parsed.output);
            } else {
              reject(new Error(`Invalid response for ${method.name}`));
            }
          },
          reject,
        });
      }),
  };
}
