import { unknown_list_schema } from '../../../kernel';
import * as valibot from 'valibot';
import { RAW_LIST_ENTRY_FIELD, RAW_USER_LIST_FIELD, USER_LIST_CHUNK_ADAPTATION_KIND } from './user_list_chunk_adapter_constants';
import { user_list_entry_record_schema, user_list_state_input_schema } from './user_list_record';
import type { user_list_entry_record, user_list_state_input } from './user_list_record';

/** What the chunk adapter dropped or could not read. The chunk fetch logs it and the run report sums it. */
export interface user_list_chunk_report {
  readonly null_entry_count: number;
  /** Entries that are not an object, or whose media id, status, score or progress is missing or out of range. */
  readonly invalid_entry_count: number;
  /** Entries whose media id an earlier status list of the chunk already had: the first one is kept. */
  readonly repeated_media_id_count: number;
  /** Lists that are not an object or lack the custom list flag or the entries. */
  readonly invalid_list_count: number;
}

export interface readable_user_list_chunk {
  readonly chunk_kind: typeof USER_LIST_CHUNK_ADAPTATION_KIND.readable;
  readonly has_next_chunk: boolean;
  /** User.updatedAt in seconds, the value the state record keeps. */
  readonly user_updated_at: user_list_state_input['user_updated_at'];
  readonly entries: readonly user_list_entry_record[];
  readonly report: user_list_chunk_report;
}

export interface unreadable_user_list_chunk {
  readonly chunk_kind: typeof USER_LIST_CHUNK_ADAPTATION_KIND.unreadable;
  /** The AniList name of the first chunk level field that is missing or invalid. */
  readonly failed_field_name: string;
}

export type user_list_chunk_adaptation = readable_user_list_chunk | unreadable_user_list_chunk;

interface list_entry_reading {
  readonly entry_records: readonly user_list_entry_record[];
  readonly null_entry_count: number;
  readonly invalid_entry_count: number;
}

interface chunk_lists_reading {
  readonly entries: readonly user_list_entry_record[];
  readonly report: user_list_chunk_report;
}

const raw_chunk_schema = valibot.object({
  [RAW_USER_LIST_FIELD.collection]: valibot.object({
    [RAW_USER_LIST_FIELD.has_next_chunk]: valibot.boolean(),
    [RAW_USER_LIST_FIELD.lists]: unknown_list_schema,
    [RAW_USER_LIST_FIELD.user]: valibot.object({
      [RAW_USER_LIST_FIELD.updated_at]: user_list_state_input_schema.entries.user_updated_at,
    }),
  }),
});

const raw_list_schema = valibot.object({
  [RAW_USER_LIST_FIELD.is_custom_list]: valibot.boolean(),
  [RAW_USER_LIST_FIELD.entries]: unknown_list_schema,
});

const raw_entry_schema = valibot.object({
  [RAW_LIST_ENTRY_FIELD.media]: valibot.object({ [RAW_LIST_ENTRY_FIELD.media_id]: valibot.number() }),
  [RAW_LIST_ENTRY_FIELD.progress]: valibot.number(),
  // AniList leaves this empty for media without volumes.
  [RAW_LIST_ENTRY_FIELD.progress_volumes]: valibot.nullable(valibot.number()),
  [RAW_LIST_ENTRY_FIELD.score]: valibot.number(),
  [RAW_LIST_ENTRY_FIELD.status]: valibot.string(),
});

const path_key_schema = valibot.string();

function failed_field_name_of(first_issue: valibot.BaseIssue<unknown>): string {
  const key_parsing = valibot.safeParse(path_key_schema, first_issue.path?.at(-1)?.key);
  return key_parsing.success ? key_parsing.output : RAW_USER_LIST_FIELD.collection;
}

/** One raw list entry as AniList answers it; null when it cannot be stored. */
export function read_user_list_entry_record(raw_entry: unknown): user_list_entry_record | null {
  const entry_parsing = valibot.safeParse(raw_entry_schema, raw_entry);
  if (!entry_parsing.success) {
    return null;
  }
  const raw_fields = entry_parsing.output;
  const record_parsing = valibot.safeParse(user_list_entry_record_schema, {
    media_id: raw_fields[RAW_LIST_ENTRY_FIELD.media][RAW_LIST_ENTRY_FIELD.media_id],
    list_status: raw_fields[RAW_LIST_ENTRY_FIELD.status],
    score: raw_fields[RAW_LIST_ENTRY_FIELD.score],
    progress: raw_fields[RAW_LIST_ENTRY_FIELD.progress],
    progress_volumes: raw_fields[RAW_LIST_ENTRY_FIELD.progress_volumes] ?? 0,
  });
  return record_parsing.success ? record_parsing.output : null;
}

function is_present_entry(raw_entry: unknown): boolean {
  return raw_entry !== null && raw_entry !== undefined;
}

function is_entry_record(candidate_record: user_list_entry_record | null): candidate_record is user_list_entry_record {
  return candidate_record !== null;
}

function read_list_entries(raw_entries: readonly unknown[]): list_entry_reading {
  const present_entries = raw_entries.filter(is_present_entry);
  const entry_records = present_entries.map(read_user_list_entry_record).filter(is_entry_record);
  return {
    entry_records,
    null_entry_count: raw_entries.length - present_entries.length,
    invalid_entry_count: present_entries.length - entry_records.length,
  };
}

function sum_of_readings(readings: readonly list_entry_reading[], pick_count: (reading: list_entry_reading) => number): number {
  return readings.reduce((total_count, reading) => total_count + pick_count(reading), 0);
}

export function first_record_per_media_id(entry_records: readonly user_list_entry_record[]): user_list_entry_record[] {
  const first_records = new Map<user_list_entry_record['media_id'], user_list_entry_record>();
  for (const entry_record of entry_records) {
    if (!first_records.has(entry_record.media_id)) {
      first_records.set(entry_record.media_id, entry_record);
    }
  }
  return [...first_records.values()];
}

function adapt_lists(raw_lists: readonly unknown[]): chunk_lists_reading {
  const readings: list_entry_reading[] = [];
  let invalid_list_count = 0;
  for (const raw_list of raw_lists) {
    const list_parsing = valibot.safeParse(raw_list_schema, raw_list);
    if (!list_parsing.success) {
      invalid_list_count += 1;
    } else if (!list_parsing.output[RAW_USER_LIST_FIELD.is_custom_list]) {
      readings.push(read_list_entries(list_parsing.output[RAW_USER_LIST_FIELD.entries]));
    }
  }
  const all_records = readings.flatMap((reading) => reading.entry_records);
  const entries = first_record_per_media_id(all_records);
  return {
    entries,
    report: {
      null_entry_count: sum_of_readings(readings, (reading) => reading.null_entry_count),
      invalid_entry_count: sum_of_readings(readings, (reading) => reading.invalid_entry_count),
      repeated_media_id_count: all_records.length - entries.length,
      invalid_list_count,
    },
  };
}

/**
 * Reads the data part of one AniList answer to the user list query. A chunk is unreadable when the collection (null for a private or unknown
 * user), hasNextChunk, the lists or User.updatedAt is missing or of the wrong kind: the fetch then decides what to do. Lists with the custom
 * list flag are skipped because their entries repeat the status lists. Inside a readable chunk a null entry, an invalid entry and a media id
 * that an earlier list already had are dropped and counted, so one bad entry never costs the other entries.
 */
export function adapt_user_list_chunk(raw_data: unknown): user_list_chunk_adaptation {
  const chunk_parsing = valibot.safeParse(raw_chunk_schema, raw_data);
  if (!chunk_parsing.success) {
    return {
      chunk_kind: USER_LIST_CHUNK_ADAPTATION_KIND.unreadable,
      failed_field_name: failed_field_name_of(chunk_parsing.issues[0]),
    };
  }
  const collection = chunk_parsing.output[RAW_USER_LIST_FIELD.collection];
  const lists_reading = adapt_lists(collection[RAW_USER_LIST_FIELD.lists]);
  return {
    chunk_kind: USER_LIST_CHUNK_ADAPTATION_KIND.readable,
    has_next_chunk: collection[RAW_USER_LIST_FIELD.has_next_chunk],
    user_updated_at: collection[RAW_USER_LIST_FIELD.user][RAW_USER_LIST_FIELD.updated_at],
    entries: lists_reading.entries,
    report: lists_reading.report,
  };
}
