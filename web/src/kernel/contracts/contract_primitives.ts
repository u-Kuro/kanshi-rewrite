import * as valibot from 'valibot';
import { HTTPS_URL_PATTERN, RELEASE_LABEL_PATTERN, SHA256_HEX_PATTERN } from './contract_constants';

export const integer_schema = valibot.pipe(valibot.number(), valibot.integer());
export const safe_integer_schema = valibot.pipe(valibot.number(), valibot.safeInteger());

export function safe_integer_at_least(lowest_allowed: number) {
  return valibot.pipe(safe_integer_schema, valibot.minValue(lowest_allowed));
}

export function text_keyed_schema<entry_schema extends valibot.GenericSchema>(value_schema: entry_schema) {
  return valibot.record(valibot.string(), value_schema);
}

export const number_record_schema = text_keyed_schema(valibot.number());
export const plain_object_schema = text_keyed_schema(valibot.unknown());

export function string_matching(required_pattern: RegExp) {
  return valibot.pipe(valibot.string(), valibot.regex(required_pattern));
}

export const release_number_schema = valibot.pipe(safe_integer_at_least(1), valibot.brand('ReleaseNumber'));
export type release_number = valibot.InferOutput<typeof release_number_schema>;

export const release_label_schema = valibot.pipe(string_matching(RELEASE_LABEL_PATTERN), valibot.brand('ReleaseLabel'));
export type release_label = valibot.InferOutput<typeof release_label_schema>;

export const finite_number_schema = valibot.pipe(valibot.number(), valibot.finite());
export const non_empty_string_schema = valibot.pipe(valibot.string(), valibot.minLength(1));
export const format_version_schema = safe_integer_at_least(1);
export const record_count_schema = safe_integer_at_least(0);
export const https_url_schema = string_matching(HTTPS_URL_PATTERN);
export const sha256_hex_schema = string_matching(SHA256_HEX_PATTERN);

export const unknown_list_schema = valibot.array(valibot.unknown());
