import { create_port_transport, serve_rpc } from '../../../kernel';
import type { message_endpoint } from '../../../kernel';
import { create_recommendation_rpc_handlers } from './recommendation_rpc_handlers';
import type { boosting_api_loader } from './recommendation_rpc_handlers';

/** Serves the recommendation methods on one end of a worker channel; the returned function stops serving. */
export function serve_recommendation_worker(endpoint: message_endpoint, load_api: boosting_api_loader): () => void {
  const transport = create_port_transport(endpoint);
  return serve_rpc(transport, create_recommendation_rpc_handlers(transport, load_api));
}
