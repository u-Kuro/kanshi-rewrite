import { describe, expect, it } from 'vitest';
import { adapt_user_list_chunk } from './user_list_chunk_adapter';
import type { user_list_chunk_adaptation, user_list_chunk_report } from './user_list_chunk_adapter';
import { RAW_LIST_ENTRY_FIELD, RAW_USER_LIST_FIELD, USER_LIST_CHUNK_ADAPTATION_KIND } from './user_list_chunk_adapter_constants';
import { raw_chunk_of, raw_chunk_with_user_of, raw_entry_of, raw_list_of, raw_status_list_of } from './user_list_chunk_test_support';
import type { user_list_entry_record } from './user_list_record';
import { USER_LIST_STATUSES } from './user_list_statuses';
import { MAXIMUM_USER_SCORE } from './user_list_storage_constants';

const CHUNK_UPDATED_AT = 1700000321;
const UNKNOWN_STATUS_TEXT = 'ON_A_JOURNEY';
const NOT_A_NUMBER_TEXT = 'not a number';

const WATCHING_RECORD: user_list_entry_record = { media_id: 11, list_status: USER_LIST_STATUSES.current, score: 0, progress: 3, progress_volumes: 0 };
const FINISHED_RECORD: user_list_entry_record = { media_id: 12, list_status: USER_LIST_STATUSES.completed, score: 85, progress: 24, progress_volumes: 1 };
const PLANNED_RECORD: user_list_entry_record = { media_id: 13, list_status: USER_LIST_STATUSES.planning, score: 0, progress: 0, progress_volumes: 0 };
const LATER_FINISHED_RECORD: user_list_entry_record = {
  ...FINISHED_RECORD,
  list_status: USER_LIST_STATUSES.repeating,
  progress: FINISHED_RECORD.progress + 1, progress_volumes: 0,
};

/** Entries the adapter cannot read: an unknown status, a score above the scale, no media object and a bare number. */
const INVALID_RAW_ENTRIES: readonly unknown[] = [
  { ...raw_entry_of(WATCHING_RECORD), [RAW_LIST_ENTRY_FIELD.status]: UNKNOWN_STATUS_TEXT },
  { ...raw_entry_of(WATCHING_RECORD), [RAW_LIST_ENTRY_FIELD.score]: MAXIMUM_USER_SCORE + 1 },
  { ...raw_entry_of(WATCHING_RECORD), [RAW_LIST_ENTRY_FIELD.media]: null },
  CHUNK_UPDATED_AT,
];

const NO_DROPS_REPORT = { null_entry_count: 0, invalid_entry_count: 0, repeated_media_id_count: 0, invalid_list_count: 0 };

function unreadable_chunk_of(failed_field_name: string): user_list_chunk_adaptation {
  return { chunk_kind: USER_LIST_CHUNK_ADAPTATION_KIND.unreadable, failed_field_name };
}

function readable_adaptation_of(
  has_next_chunk: boolean,
  entries: readonly user_list_entry_record[],
  report: user_list_chunk_report,
): user_list_chunk_adaptation {
  return { chunk_kind: USER_LIST_CHUNK_ADAPTATION_KIND.readable, has_next_chunk, user_updated_at: CHUNK_UPDATED_AT, entries, report };
}

const COLLECTION_UNREADABLE_ADAPTATION = unreadable_chunk_of(RAW_USER_LIST_FIELD.collection);

const ADAPTATION_CASES = [
  {
    case_name: 'status lists next to a custom list that repeats their entries',
    raw_data: raw_chunk_of(
      true,
      [
        raw_status_list_of(WATCHING_RECORD, FINISHED_RECORD),
        raw_status_list_of(PLANNED_RECORD),
        raw_list_of(true, [raw_entry_of(FINISHED_RECORD), raw_entry_of(PLANNED_RECORD)]),
      ],
      CHUNK_UPDATED_AT,
    ),
    expected_adaptation: readable_adaptation_of(true, [WATCHING_RECORD, FINISHED_RECORD, PLANNED_RECORD], NO_DROPS_REPORT),
  },
  {
    case_name: 'a last chunk with a null entry, invalid entries, a repeated media id and two invalid lists',
    raw_data: raw_chunk_of(
      false,
      [
        raw_list_of(false, [raw_entry_of(WATCHING_RECORD), null, ...INVALID_RAW_ENTRIES, raw_entry_of(FINISHED_RECORD)]),
        raw_status_list_of(LATER_FINISHED_RECORD),
        null,
        { [RAW_USER_LIST_FIELD.entries]: [] },
      ],
      CHUNK_UPDATED_AT,
    ),
    expected_adaptation: readable_adaptation_of(false, [WATCHING_RECORD, FINISHED_RECORD], {
      ...NO_DROPS_REPORT,
      null_entry_count: 1,
      invalid_entry_count: INVALID_RAW_ENTRIES.length,
      repeated_media_id_count: 1,
      invalid_list_count: 2,
    }),
  },
  {
    case_name: 'an answer that is not an object',
    raw_data: undefined,
    expected_adaptation: COLLECTION_UNREADABLE_ADAPTATION,
  },
  {
    case_name: 'a next chunk flag that is no boolean',
    raw_data: raw_chunk_of(NOT_A_NUMBER_TEXT, [], CHUNK_UPDATED_AT),
    expected_adaptation: unreadable_chunk_of(RAW_USER_LIST_FIELD.has_next_chunk),
  },
  {
    case_name: 'lists that are no array',
    raw_data: raw_chunk_of(false, null, CHUNK_UPDATED_AT),
    expected_adaptation: unreadable_chunk_of(RAW_USER_LIST_FIELD.lists),
  },
  {
    case_name: 'a collection that is null',
    raw_data: { [RAW_USER_LIST_FIELD.collection]: null },
    expected_adaptation: COLLECTION_UNREADABLE_ADAPTATION,
  },
  {
    case_name: 'a user that is null',
    raw_data: raw_chunk_with_user_of(false, [], null),
    expected_adaptation: unreadable_chunk_of(RAW_USER_LIST_FIELD.user),
  },
  {
    case_name: 'an update time below zero',
    raw_data: raw_chunk_of(false, [], -CHUNK_UPDATED_AT),
    expected_adaptation: unreadable_chunk_of(RAW_USER_LIST_FIELD.updated_at),
  },
  {
    case_name: 'an update time that is no number',
    raw_data: raw_chunk_with_user_of(false, [], { [RAW_USER_LIST_FIELD.updated_at]: NOT_A_NUMBER_TEXT }),
    expected_adaptation: unreadable_chunk_of(RAW_USER_LIST_FIELD.updated_at),
  },
];

describe('adapt_user_list_chunk', () => {
  it.each(ADAPTATION_CASES)('adapts $case_name', ({ raw_data, expected_adaptation }) => {
    expect(adapt_user_list_chunk(raw_data)).toEqual(expected_adaptation);
  });
});
