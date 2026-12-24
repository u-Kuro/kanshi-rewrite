import { create_port_transport } from './message_transport';
import { create_rpc_caller } from './rpc_caller';
import type { rpc_caller } from './rpc_caller';
import type { rpc_handler_entry } from './rpc_method';
import { serve_rpc } from './rpc_server';

/** Serves the handlers on one end of a message channel and returns a caller on the other end. */
export function connect_caller(handlers: readonly rpc_handler_entry[]): rpc_caller {
  const channel = new MessageChannel();
  channel.port1.start();
  channel.port2.start();
  serve_rpc(create_port_transport(channel.port2), handlers);
  return create_rpc_caller(create_port_transport(channel.port1));
}
