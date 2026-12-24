import * as valibot from 'valibot';
import { define_rpc_method } from '../../../kernel';
import { settings_record_schema } from './settings_record';

export const read_settings_method = define_rpc_method('settings.read', valibot.object({}), settings_record_schema);
