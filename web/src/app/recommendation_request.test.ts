import * as valibot from 'valibot';
import { expect, test } from 'vitest';
import { load_fixture } from '../kernel/contracts/contract_fixtures_test_support';
import { ALGORITHM_FEATURE_NAMES, set_algorithm_features_excluded } from '../slices/algorithm_filter';
import { begin_catalog_import, CATALOG_STORE_KINDS, media_entry_record_schema } from '../slices/catalog';
import { DEFAULT_TRAINING_PARAMS } from '../slices/recommendations';
import { replace_user_list, USER_LIST_STATUS_VALUES } from '../slices/user_list';
import { open_home_database } from './home_test_support';
import { read_build_request } from './recommendation_request';

const SCORE = 80;
const UNLISTED_MEDIA_ID = 2;

test('the request ranks every catalog title and trains on the listed ones the catalog holds', async () => {
  const database = await open_home_database();
  const listed_entry = valibot.parse(media_entry_record_schema, load_fixture('media_entry_record.json'));
  const unlisted_entry = { ...listed_entry, media_id: UNLISTED_MEDIA_ID };
  const catalog_import = await begin_catalog_import(database);
  await catalog_import.write_batch(
    CATALOG_STORE_KINDS.entries,
    [listed_entry, unlisted_entry].map((entry) => ({ media_id: entry.media_id, value: entry })),
  );
  await catalog_import.flip();
  const list_values = { list_status: USER_LIST_STATUS_VALUES[0], score: SCORE, progress: 0, progress_volumes: 0 };
  // The second list entry has no catalog title, so it cannot teach the model.
  await replace_user_list(database, { username: 'someone', user_updated_at: 0 }, [
    { media_id: listed_entry.media_id, ...list_values },
    { media_id: 3, ...list_values },
  ]);
  const excluded = ALGORITHM_FEATURE_NAMES.slice(0, 1);
  await set_algorithm_features_excluded(database, excluded, true);
  const request = await read_build_request(database);
  expect(request.pool.map((media) => media.media_id)).toEqual([listed_entry.media_id, UNLISTED_MEDIA_ID]);
  expect(request.user_media).toEqual([request.pool[0]]);
  expect(request.user_scores).toEqual([SCORE]);
  expect(request.training_entries).toEqual([
    { media_id: 1, score: SCORE, popularity: 500, relation_edges: [{ relation_type: 'ADAPTATION', related_media_id: 7 }] },
  ]);
  expect(request.excluded_features).toEqual(excluded);
  expect(request.params).toBe(DEFAULT_TRAINING_PARAMS);
});
