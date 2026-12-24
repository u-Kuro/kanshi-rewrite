import { RAW_PAGE_FIELD } from './media_page_adapter_constants';
import { nullable_count_schema } from './media_entry_schema_helpers';
import { RAW_PREVIOUS_AIRING_FIELD } from './media_object_adapter_constants';
import * as valibot from 'valibot';
import { plain_object_schema } from '../../../kernel';
import { UNRECOGNIZED_ENUM_VALUE, unknown_list_schema } from '../../../kernel';

export type plain_object = Readonly<Record<string, unknown>>;

/** One enum text that AniList sent and this app does not know. The page adapter counts these once per value and field. */
export interface unrecognized_value_occurrence {
  readonly field_name: string;
  readonly raw_text: string;
}

export interface enum_text_reading {
  /** The known text, UNRECOGNIZED for an unknown text, or null when the value is not a text. */
  readonly text: string | null;
  readonly occurrence: unrecognized_value_occurrence | null;
}

const EMPTY_PLAIN_OBJECT: plain_object = {};
const text_schema = valibot.string();

export function plain_object_or_null(candidate: unknown): plain_object | null {
  const parsing = valibot.safeParse(plain_object_schema, candidate);
  return parsing.success && !Array.isArray(candidate) ? parsing.output : null;
}

export function plain_object_or_empty(candidate: unknown): plain_object {
  return plain_object_or_null(candidate) ?? EMPTY_PLAIN_OBJECT;
}

export function list_or_empty(candidate: unknown): readonly unknown[] {
  const parsing = valibot.safeParse(unknown_list_schema, candidate);
  return parsing.success ? parsing.output : [];
}

/** The parsed value when the candidate passes the schema, the fallback when it does not. */
export function parsed_or_fallback<schema extends valibot.GenericSchema>(
  value_schema: schema,
  candidate: unknown,
  fallback: valibot.InferOutput<schema>,
): valibot.InferOutput<schema> {
  const parsing = valibot.safeParse(value_schema, candidate);
  return parsing.success ? parsing.output : fallback;
}

/** The candidates that pass the element schema, in order. The others are dropped. */
export function valid_elements<schema extends valibot.GenericSchema>(
  element_schema: schema,
  candidates: readonly unknown[],
): valibot.InferOutput<schema>[] {
  return candidates.flatMap((candidate) => {
    const parsing = valibot.safeParse(element_schema, candidate);
    return parsing.success ? [parsing.output] : [];
  });
}

export function read_enum_text(candidate: unknown, known_values: readonly string[], field_name: string): enum_text_reading {
  if (!valibot.is(text_schema, candidate)) {
    return { text: null, occurrence: null };
  }
  if (known_values.includes(candidate)) {
    return { text: candidate, occurrence: null };
  }
  return { text: UNRECOGNIZED_ENUM_VALUE, occurrence: { field_name, raw_text: candidate } };
}

export function occurrences_of(readings: readonly enum_text_reading[]): unrecognized_value_occurrence[] {
  return readings.flatMap((reading) => (reading.occurrence === null ? [] : [reading.occurrence]));
}

/** The shape of an answered Page whose media list has the given shape. */
export function page_of_media_schema<media_list_schema extends valibot.GenericSchema>(media_list_schema: media_list_schema) {
  return valibot.object({ [RAW_PAGE_FIELD.page]: valibot.object({ [RAW_PAGE_FIELD.media]: media_list_schema }) });
}

/** The episode number inside the raw Media.previousAiringEpisode, null when AniList names none. */
export function read_previous_aired_episode(raw_airing: unknown): number | null {
  return parsed_or_fallback(nullable_count_schema, plain_object_or_empty(raw_airing)[RAW_PREVIOUS_AIRING_FIELD.episode], null);
}
