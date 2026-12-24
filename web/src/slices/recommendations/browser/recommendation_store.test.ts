import { describe, expect, it } from 'vitest';
import 'fake-indexeddb/auto';
import { read_recommendations, read_title_items, replace_recommendations } from './recommendation_store';
import {
  CORRUPT_RECOMMENDATION_RECORDS,
  expect_stored_recommendations,
  FALLBACK_RUN_SUMMARY,
  FALLBACK_RUN_SUMMARY_RECORD,
  FIRST_RECOMMENDED_ENTRY,
  MODEL_RUN_RANKING_RECORDS,
  MODEL_RUN_RANKINGS,
  MODEL_RUN_SUMMARY,
  MODEL_RUN_SUMMARY_RECORD,
  put_raw_recommendation_record,
  REFUSED_RECOMMENDATION_REPLACEMENTS,
  SECOND_RECOMMENDED_ENTRY,
  THIRD_RECOMMENDED_ENTRY,
  with_fresh_recommendation_database,
} from './recommendation_store_test_support';

function store_fallback_run(database: IDBDatabase): Promise<void> {
  return replace_recommendations(database, FALLBACK_RUN_SUMMARY, [THIRD_RECOMMENDED_ENTRY], [], []);
}

describe('recommendation store', () => {
  it('reads a database nothing was stored in as no summary and no entries', () =>
    with_fresh_recommendation_database(async (database) => {
      await expect_stored_recommendations(database, null, [], []);
    }));

  it('stores the summary, the entries and the rankings and reads them back in key order', () =>
    with_fresh_recommendation_database(async (database) => {
      const unsorted_entries = [SECOND_RECOMMENDED_ENTRY, FIRST_RECOMMENDED_ENTRY];
      await replace_recommendations(database, MODEL_RUN_SUMMARY, unsorted_entries, MODEL_RUN_RANKINGS, []);
      await expect_stored_recommendations(database, MODEL_RUN_SUMMARY_RECORD, [FIRST_RECOMMENDED_ENTRY, SECOND_RECOMMENDED_ENTRY], MODEL_RUN_RANKING_RECORDS);
    }));

  it('keeps a missing error figure as null after a fallback run', () =>
    with_fresh_recommendation_database(async (database) => {
      await store_fallback_run(database);
      const stored_run = await read_recommendations(database);
      expect(stored_run.summary?.recommendation_error).toBeNull();
    }));

  it('replaces the whole run, so entries and rankings missing from the new run are gone', () =>
    with_fresh_recommendation_database(async (database) => {
      const earlier_entries = [FIRST_RECOMMENDED_ENTRY, SECOND_RECOMMENDED_ENTRY];
      await replace_recommendations(database, MODEL_RUN_SUMMARY, earlier_entries, MODEL_RUN_RANKINGS, []);
      await store_fallback_run(database);
      await expect_stored_recommendations(database, FALLBACK_RUN_SUMMARY_RECORD, [THIRD_RECOMMENDED_ENTRY], []);
    }));

  it.each(CORRUPT_RECOMMENDATION_RECORDS)('refuses to read $label', (corrupt_case) =>
    with_fresh_recommendation_database(async (database) => {
      await put_raw_recommendation_record(database, corrupt_case.store_name, corrupt_case.raw_record);
      await expect(read_recommendations(database)).rejects.toThrow();
    }),
  );

  it.each(REFUSED_RECOMMENDATION_REPLACEMENTS)('refuses $label and keeps the stored run', (refused_case) =>
    with_fresh_recommendation_database(async (database) => {
      const kept_entries = [FIRST_RECOMMENDED_ENTRY];
      await replace_recommendations(database, MODEL_RUN_SUMMARY, kept_entries, MODEL_RUN_RANKINGS, []);
      const refused_rankings = refused_case.rankings ?? MODEL_RUN_RANKINGS;
      await expect(replace_recommendations(database, refused_case.summary, refused_case.entries, refused_rankings, [])).rejects.toThrow();
      await expect_stored_recommendations(database, MODEL_RUN_SUMMARY_RECORD, kept_entries, MODEL_RUN_RANKING_RECORDS);
    }),
  );
});

describe('the items of one title', () => {
  const kept_items = { media_id: FIRST_RECOMMENDED_ENTRY.media_id, groups: [{ group_name: 'genres', item_names: ['Drama'] }] };

  it('are read by media id and go with the run that named them', () =>
    with_fresh_recommendation_database(async (database) => {
      await replace_recommendations(database, MODEL_RUN_SUMMARY, [FIRST_RECOMMENDED_ENTRY], MODEL_RUN_RANKINGS, [kept_items]);
      const before_replacement = await read_title_items(database, kept_items.media_id);
      await store_fallback_run(database);
      expect([before_replacement, await read_title_items(database, kept_items.media_id)]).toEqual([kept_items, null]);
    }));
});
