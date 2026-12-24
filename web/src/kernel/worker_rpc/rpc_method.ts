import * as valibot from 'valibot';

export interface rpc_method_contract<request_payload, response_payload> {
  readonly name: string;
  readonly request_schema: valibot.GenericSchema<request_payload>;
  readonly response_schema: valibot.GenericSchema<response_payload>;
}

export interface rpc_handler_entry {
  readonly method_name: string;
  readonly handle_raw: (payload: unknown) => Promise<unknown>;
}

export function define_rpc_method<request_payload, response_payload>(
  name: string,
  request_schema: valibot.GenericSchema<request_payload>,
  response_schema: valibot.GenericSchema<response_payload>,
): rpc_method_contract<request_payload, response_payload> {
  return { name, request_schema, response_schema };
}

export function bind_rpc_handler<request_payload, response_payload>(
  method: rpc_method_contract<request_payload, response_payload>,
  handle: (request: request_payload) => response_payload | Promise<response_payload>,
): rpc_handler_entry {
  return {
    method_name: method.name,
    handle_raw: async (payload: unknown): Promise<unknown> => {
      const response = await handle(valibot.parse(method.request_schema, payload));
      return valibot.parse(method.response_schema, response);
    },
  };
}
