import * as valibot from 'valibot';
import type { settings_entry } from './settings_entry';

export const COLOR_SCHEME_VALUES = { system: 'system', light: 'light', dark: 'dark' } as const;

export const color_scheme_schema = valibot.picklist(Object.values(COLOR_SCHEME_VALUES));

export type color_scheme = valibot.InferOutput<typeof color_scheme_schema>;

export const COLOR_SCHEME_ENTRY: settings_entry<color_scheme> = {
  entry_name: 'color_scheme',
  value_schema: color_scheme_schema,
  default_value: COLOR_SCHEME_VALUES.system,
};
