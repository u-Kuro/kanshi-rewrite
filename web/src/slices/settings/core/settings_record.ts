import * as valibot from 'valibot';

export const SETTINGS_SCHEMA_VERSION = 1;

export const settings_record_schema = valibot.object({
  schema_version: valibot.literal(SETTINGS_SCHEMA_VERSION),
});

export type settings_record = valibot.InferOutput<typeof settings_record_schema>;

export const DEFAULT_SETTINGS_RECORD: settings_record = { schema_version: SETTINGS_SCHEMA_VERSION };
