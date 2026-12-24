import type * as valibot from 'valibot';

/** One named setting: the key it is stored under, how a stored value is checked, and what is used when nothing valid is stored. */
export interface settings_entry<stored_value> {
  readonly entry_name: string;
  readonly value_schema: valibot.GenericSchema<stored_value>;
  readonly default_value: stored_value;
}
