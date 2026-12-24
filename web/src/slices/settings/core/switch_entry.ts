import * as valibot from 'valibot';
import type { settings_entry } from './settings_entry';

/** A setting that is only on or off. */
export function create_switch_entry(entry_name: string, default_value: boolean): settings_entry<boolean> {
  return { entry_name, value_schema: valibot.boolean(), default_value };
}
