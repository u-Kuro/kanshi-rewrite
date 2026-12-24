import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { import_entries_and_details_and_flip } from '../../catalog/browser/catalog_store_test_support';
import { VALID_MEDIA_DETAILS_RECORD, VALID_MEDIA_ENTRY_RECORD } from '../../catalog/core/media_entry_fixtures_test_support';
import { read_recommendations, replace_recommendations } from '../../recommendations';
import { FIRST_RECOMMENDED_ENTRY } from '../../recommendations/browser/recommendation_store_test_support';
import { replace_user_list } from '../../user_list';
import { LIST_FIRST_ENTRY, LIST_FIRST_STATE } from '../../user_list/browser/user_list_store_test_support';
import { load_media_library } from './media_library_loader';
import { EMPTY_MEDIA_LIBRARY, open_empty_library_database } from './media_library_test_support';

const LISTED_MEDIA_ID = VALID_MEDIA_ENTRY_RECORD.media_id;
const BARE_MEDIA_ID = 900_000;

test('the media library of an empty database is empty', async () => {
  const library = await load_media_library(await open_empty_library_database());
  expect(library).toStrictEqual(EMPTY_MEDIA_LIBRARY);
});

test('the media library joins catalog, user list and recommendations by media id', async () => {
  const database = await open_empty_library_database();
  const bare_entry = { ...VALID_MEDIA_ENTRY_RECORD, media_id: BARE_MEDIA_ID };
  const user_entry = { ...LIST_FIRST_ENTRY, media_id: LISTED_MEDIA_ID };
  const scored_entry = { ...FIRST_RECOMMENDED_ENTRY, media_id: LISTED_MEDIA_ID };
  await import_entries_and_details_and_flip(database, [VALID_MEDIA_ENTRY_RECORD, bare_entry], [VALID_MEDIA_DETAILS_RECORD]);
  await replace_user_list(database, LIST_FIRST_STATE, [user_entry]);
  const { rankings } = await read_recommendations(database);
  const summary = {
    weighted_score_mode: null,
    anime_popularity_mode: null,
    manga_popularity_mode: null,
    novel_popularity_mode: null,
    recommendation_error: null,
  };
  await replace_recommendations(database, summary, [scored_entry], rankings, []);

  const library = await load_media_library(database);

  const detail_facts = { duration_minutes: VALID_MEDIA_DETAILS_RECORD.duration, has_trailer: VALID_MEDIA_DETAILS_RECORD.trailer !== null };
  expect(library.subjects).toStrictEqual([
    { entry: VALID_MEDIA_ENTRY_RECORD, detail_facts, user_entry },
    { entry: bare_entry, detail_facts: null, user_entry: null },
  ]);
  expect(library.details_by_media_id.get(LISTED_MEDIA_ID)).toStrictEqual(VALID_MEDIA_DETAILS_RECORD);
  expect(library.scores_by_media_id.get(LISTED_MEDIA_ID)).toStrictEqual(scored_entry);
});
