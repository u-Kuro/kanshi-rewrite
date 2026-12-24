import { create_port_transport, serve_rpc } from '../kernel';
import { settings_rpc_handlers } from '../slices/settings';

serve_rpc(create_port_transport(self), settings_rpc_handlers);
