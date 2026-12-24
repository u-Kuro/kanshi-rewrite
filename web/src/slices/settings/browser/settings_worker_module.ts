import { bind_rpc_handler } from '../../../kernel';
import type { rpc_handler_entry } from '../../../kernel';
import { DEFAULT_SETTINGS_RECORD } from '../core/settings_record';
import { read_settings_method } from '../core/settings_rpc_contract';

export const settings_rpc_handlers: readonly rpc_handler_entry[] = [
  bind_rpc_handler(read_settings_method, () => DEFAULT_SETTINGS_RECORD),
];
