// Helpers shared by the recommendation storage tests. Nothing outside the tests imports this file.
import { expect } from 'vitest';
import { TRANSACTION_MODES, STORE_OPEN_STATUSES, create_named_store_runner, open_versioned_store, request_result, MEDIA_FIELD_NAMES } from '../../../kernel';
import { AFFINITY_KINDS } from '../core/affinity_kind_constants';
import type { affinity_ranking_record, group_affinity_ranking_record } from '../core/affinity_ranking_record';
import { RECOMMENDATION_LEVELS } from '../core/recommendation_levels';
import type {
  recommendation_entry_record,
  recommendation_summary_input,
  recommendation_summary_record,
} from '../core/recommendation_record';
import {
  AFFINITY_RANKING_STORE_NAME,
  MINIMUM_RECOMMENDATION_MEDIA_ID,
  RECOMMENDATION_ENTRY_STORE_NAME,
  RECOMMENDATION_SUMMARY_KEY,
  RECOMMENDATION_SUMMARY_STORE_NAME,
} from '../core/recommendation_storage_constants';
import { create_recommendation_stores, read_recommendations } from './recommendation_store';
import type { database_work } from '../../../kernel';

const EMPTY_RECOMMENDATION_DATABASE_VERSION = 0;
const RECOMMENDATION_TEST_DATABASE_VERSION = 1;
const RECOMMENDATION_TEST_DATABASE_PREFIX = 'recommendation-store-test-';
const RECOMMENDATION_NOT_READY_MESSAGE = 'The recommendation database was expected to open';
const FIRST_RECOMMENDED_MEDIA_ID = 41;
const SECOND_RECOMMENDED_MEDIA_ID = 52;
const THIRD_RECOMMENDED_MEDIA_ID = 63;
const STRONG_PREDICTED_SCORE = 81.25;
const MODEST_PREDICTED_SCORE = 64.5;
const STRONG_ADJUSTED_SCORE = 79.5;
const MODEST_ADJUSTED_SCORE = 61.75;
const MODEL_WEIGHTED_SCORE_MODE = 74;
const MODEL_ANIME_POPULARITY_MODE = 5100;
const MODEL_MANGA_POPULARITY_MODE = 1700;
const MODEL_NOVEL_POPULARITY_MODE = 320;
const MODEL_ERROR_PERCENT = 12.5;
const FALLBACK_WEIGHTED_SCORE_MODE = 71;
const FALLBACK_ANIME_POPULARITY_MODE = 4300;
const FALLBACK_MANGA_POPULARITY_MODE = 1500;
const FALLBACK_NOVEL_POPULARITY_MODE = 280;
const UNLISTED_RECOMMENDATION_LEVEL = 'unlisted_level';
const STRAY_RECOMMENDATION_VALUE = 1;
const WORDS_INSTEAD_OF_A_NUMBER = 'high';
const STORED_GENRE_GROUP_NAME = MEDIA_FIELD_NAMES.genres;
const STORED_TAG_GROUP_NAME = MEDIA_FIELD_NAMES.tags;
const STORED_TAG_ITEM_KEY = 'Mystery';
const STORED_TAG_AFFINITY_VALUE = 6.5;

function build_recommendation_entry(
  media_id: number,
  recommendation_level: recommendation_entry_record['recommendation_level'],
  predicted_score: number,
  adjusted_score: number,
): recommendation_entry_record {
  return { media_id, predicted_score, adjusted_score, recommendation_level };
}

export const FIRST_RECOMMENDED_ENTRY = build_recommendation_entry(
  FIRST_RECOMMENDED_MEDIA_ID,
  RECOMMENDATION_LEVELS.above_liked_media_mean,
  STRONG_PREDICTED_SCORE,
  STRONG_ADJUSTED_SCORE,
);
export const SECOND_RECOMMENDED_ENTRY = build_recommendation_entry(
  SECOND_RECOMMENDED_MEDIA_ID,
  RECOMMENDATION_LEVELS.above_all_media_mean,
  MODEST_PREDICTED_SCORE,
  MODEST_ADJUSTED_SCORE,
);
export const THIRD_RECOMMENDED_ENTRY = build_recommendation_entry(THIRD_RECOMMENDED_MEDIA_ID, RECOMMENDATION_LEVELS.not_recommended, 0, 0);

export const MODEL_RUN_SUMMARY: recommendation_summary_input = {
  weighted_score_mode: MODEL_WEIGHTED_SCORE_MODE,
  anime_popularity_mode: MODEL_ANIME_POPULARITY_MODE,
  manga_popularity_mode: MODEL_MANGA_POPULARITY_MODE,
  novel_popularity_mode: MODEL_NOVEL_POPULARITY_MODE,
  recommendation_error: MODEL_ERROR_PERCENT,
};
/** A run that used the general fallback instead of a trained model: it has no error figure. */
export const FALLBACK_RUN_SUMMARY: recommendation_summary_input = {
  weighted_score_mode: FALLBACK_WEIGHTED_SCORE_MODE,
  anime_popularity_mode: FALLBACK_ANIME_POPULARITY_MODE,
  manga_popularity_mode: FALLBACK_MANGA_POPULARITY_MODE,
  novel_popularity_mode: FALLBACK_NOVEL_POPULARITY_MODE,
  recommendation_error: null,
};

/** A summary as it sits in the database: the caller's fields plus the fixed key. */
function recommendation_summary_record_of(stored_summary: recommendation_summary_input): recommendation_summary_record {
  return { summary_key: RECOMMENDATION_SUMMARY_KEY, ...stored_summary };
}

export const MODEL_RUN_SUMMARY_RECORD = recommendation_summary_record_of(MODEL_RUN_SUMMARY);
export const FALLBACK_RUN_SUMMARY_RECORD = recommendation_summary_record_of(FALLBACK_RUN_SUMMARY);

const STORED_TAG_RANKING: group_affinity_ranking_record = {
  group_name: STORED_TAG_GROUP_NAME,
  entries: [{ item_key: STORED_TAG_ITEM_KEY, affinity_value: STORED_TAG_AFFINITY_VALUE, kind: AFFINITY_KINDS.favorite, contributes: true }],
};
const STORED_GENRE_RANKING: group_affinity_ranking_record = { group_name: STORED_GENRE_GROUP_NAME, entries: [] };
/** Handed over out of key order on purpose; the records are what a read gives back. */
export const MODEL_RUN_RANKINGS: affinity_ranking_record = [STORED_TAG_RANKING, STORED_GENRE_RANKING];
export const MODEL_RUN_RANKING_RECORDS: affinity_ranking_record = [STORED_GENRE_RANKING, STORED_TAG_RANKING];

/** Calls the store must refuse as a whole. Each has one bad argument; a case without rankings gets good ones. */
export const REFUSED_RECOMMENDATION_REPLACEMENTS = [
  {
    label: 'a level the model never gives',
    summary: MODEL_RUN_SUMMARY,
    entries: [{ ...FIRST_RECOMMENDED_ENTRY, recommendation_level: UNLISTED_RECOMMENDATION_LEVEL }],
  },
  {
    label: 'a predicted score that is not a number',
    summary: MODEL_RUN_SUMMARY,
    entries: [{ ...FIRST_RECOMMENDED_ENTRY, predicted_score: Number.NaN }],
  },
  {
    label: 'a adjusted score that is infinite',
    summary: MODEL_RUN_SUMMARY,
    entries: [{ ...FIRST_RECOMMENDED_ENTRY, adjusted_score: Number.POSITIVE_INFINITY }],
  },
  {
    label: 'a media id lower than the first valid one',
    summary: MODEL_RUN_SUMMARY,
    entries: [{ ...FIRST_RECOMMENDED_ENTRY, media_id: MINIMUM_RECOMMENDATION_MEDIA_ID - 1 }],
  },
  {
    label: 'the same media id in two entries',
    summary: MODEL_RUN_SUMMARY,
    entries: [FIRST_RECOMMENDED_ENTRY, { ...FIRST_RECOMMENDED_ENTRY, recommendation_level: RECOMMENDATION_LEVELS.not_recommended }],
  },
  {
    label: 'an entry with a field the store does not know',
    summary: MODEL_RUN_SUMMARY,
    entries: [{ ...FIRST_RECOMMENDED_ENTRY, stray_field: STRAY_RECOMMENDATION_VALUE }],
  },
  {
    label: 'a summary whose score mode is text',
    summary: { ...MODEL_RUN_SUMMARY, weighted_score_mode: WORDS_INSTEAD_OF_A_NUMBER },
    entries: [FIRST_RECOMMENDED_ENTRY],
  },
  {
    label: 'the same group name in two rankings',
    summary: FALLBACK_RUN_SUMMARY,
    entries: [THIRD_RECOMMENDED_ENTRY],
    rankings: [STORED_TAG_RANKING, STORED_TAG_RANKING],
  },
] satisfies readonly { label: string; summary: unknown; entries: unknown; rankings?: unknown }[];

/** Stored shapes the read must refuse. The raw put bypasses the checks, like a damaged database would. */
export const CORRUPT_RECOMMENDATION_RECORDS = [
  {
    label: 'a stored entry with an unknown level',
    store_name: RECOMMENDATION_ENTRY_STORE_NAME,
    raw_record: { ...FIRST_RECOMMENDED_ENTRY, recommendation_level: UNLISTED_RECOMMENDATION_LEVEL },
  },
  {
    label: 'a stored entry whose predicted score is not a number',
    store_name: RECOMMENDATION_ENTRY_STORE_NAME,
    raw_record: { ...FIRST_RECOMMENDED_ENTRY, predicted_score: Number.NaN },
  },
  {
    label: 'a stored entry without its adjusted score',
    store_name: RECOMMENDATION_ENTRY_STORE_NAME,
    raw_record: {
      media_id: FIRST_RECOMMENDED_MEDIA_ID,
      predicted_score: STRONG_PREDICTED_SCORE,
      recommendation_level: RECOMMENDATION_LEVELS.above_liked_media_mean,
    },
  },
  {
    label: 'a stored summary whose error is text',
    store_name: RECOMMENDATION_SUMMARY_STORE_NAME,
    raw_record: { ...MODEL_RUN_SUMMARY_RECORD, recommendation_error: WORDS_INSTEAD_OF_A_NUMBER },
  },
  {
    label: 'a stored ranking whose entries are not a list',
    store_name: AFFINITY_RANKING_STORE_NAME,
    raw_record: { group_name: STORED_TAG_GROUP_NAME, entries: WORDS_INSTEAD_OF_A_NUMBER },
  },
] satisfies readonly { label: string; store_name: string; raw_record: unknown }[];

let recommendation_database_counter = 0;

/** A new empty database that holds only the recommendation stores. Every call gets its own name, so tests never share data. */
export async function open_test_recommendation_database(): Promise<IDBDatabase> {
  recommendation_database_counter += 1;
  const opened_database = await open_versioned_store({
    database_name: `${RECOMMENDATION_TEST_DATABASE_PREFIX}${String(recommendation_database_counter)}`,
    factory: indexedDB,
    schema_version: RECOMMENDATION_TEST_DATABASE_VERSION,
    steps: [
      {
        from_version: EMPTY_RECOMMENDATION_DATABASE_VERSION,
        to_version: RECOMMENDATION_TEST_DATABASE_VERSION,
        run: create_recommendation_stores,
      },
    ],
  });
  if (opened_database.status !== STORE_OPEN_STATUSES.ready) {
    throw new Error(RECOMMENDATION_NOT_READY_MESSAGE);
  }
  return opened_database.database;
}

/** Runs a test body against a database nobody else has touched. */
export async function with_fresh_recommendation_database(test_body: database_work): Promise<void> {
  await test_body(await open_test_recommendation_database());
}

/** Writes a record straight into a store, past every check, the way a damaged database would hold it. */
export async function put_raw_recommendation_record(target_database: IDBDatabase, target_store_name: string, ruined_record: unknown): Promise<void> {
  await create_named_store_runner(target_store_name).run(target_database, TRANSACTION_MODES.write, (target_store) => request_result(target_store.put(ruined_record)));
}

export async function expect_stored_recommendations(
  checked_database: IDBDatabase,
  expected_summary: recommendation_summary_record | null,
  expected_entries: readonly recommendation_entry_record[],
  expected_rankings: affinity_ranking_record,
): Promise<void> {
  const stored_run = await read_recommendations(checked_database);
  expect(stored_run).toEqual({ summary: expected_summary, entries: expected_entries, rankings: expected_rankings });
}
