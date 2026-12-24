import * as valibot from 'valibot';
import { RPC_ERROR_KIND, RPC_RESPONSE_KIND, rpc_request_schema } from './rpc_envelopes';
import type { message_transport } from './message_transport';
import type { rpc_handler_entry } from './rpc_method';

function describe_failure(cause: unknown): string {
  return cause instanceof Error ? cause.message : 'Unknown failure';
}

export function serve_rpc(transport: message_transport, handlers: readonly rpc_handler_entry[]): () => void {
  const handlers_by_name = new Map(handlers.map((entry) => [entry.method_name, entry] as const));

  return transport.subscribe((incoming: unknown): void => {
    const request = valibot.safeParse(rpc_request_schema, incoming);
    if (!request.success) {
      return;
    }
    const { request_id, method, payload } = request.output;
    const entry = handlers_by_name.get(method);
    if (entry === undefined) {
      transport.post_message({ kind: RPC_ERROR_KIND, request_id, message: `Unknown method ${method}` });
      return;
    }
    entry.handle_raw(payload).then(
      (response: unknown): void => {
        transport.post_message({ kind: RPC_RESPONSE_KIND, request_id, payload: response });
      },
      (cause: unknown): void => {
        transport.post_message({ kind: RPC_ERROR_KIND, request_id, message: describe_failure(cause) });
      },
    );
  });
}
