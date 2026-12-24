import 'fake-indexeddb/auto';
import { describe, expect, test } from 'vitest';
import * as valibot from 'valibot';
import { answers_in_order, data_answer, highest_id_answer, latest_change_answer, read_sent_body } from '../core/media_page_fetch_test_support';
import type { answer_chooser } from '../core/media_page_fetch_test_support';
import { raw_data_of_page, raw_mixed_media_with_id } from '../core/media_page_fixtures_test_support';
import { MAXIMUM_CHANGE_WALK_MEDIA_COUNT, MEDIA_PAGE_QUERY_VARIABLE, MEDIA_SORT } from '../core/media_page_fetch_constants';
import { UPDATE_OVERLAP_SECONDS } from '../core/media_update_fetch_constants';
import { ANILIST_ID_FIELD, RAW_MEDIA_FIELD } from '../core/media_object_adapter_constants';
import { read_media_entry } from './catalog_record_readers';
import { open_test_catalog_database, tests_after_import, expect_sync_mark } from './catalog_store_test_support';
import { build_test_progress } from './initial_data_test_support';
import { local_catalog_build_error } from '../core/catalog_reading';
import { build_catalog_locally } from './local_catalog_build';
import { scripted_request_options } from './local_catalog_build_test_support';
import { update_catalog } from './catalog_update';
import { plain_object_schema } from '../../../kernel';

const STORED_TIME = 1_700_000_000;
const CHANGED_TIME = STORED_TIME + 1;
const OLD_TIME = STORED_TIME - UPDATE_OVERLAP_SECONDS - 1;
/** An entry that changed late in a long first build, far past the sync mark and the overlap. */
const LATE_IN_BUILD_TIME = STORED_TIME + UPDATE_OVERLAP_SECONDS + UPDATE_OVERLAP_SECONDS;
const ANIME_ID = 1;
const UNCHANGED_ID = 2;
const CHANGE_BATCH_SIZE = 1_250;
const MANGA_ID = 3;
const NEW_ID = 5;

const media_base = valibot.parse(plain_object_schema, raw_mixed_media_with_id(ANIME_ID));
const media_at = (media_id: number, updated_at: number) => ({
  ...media_base,
  [ANILIST_ID_FIELD]: media_id,
  [RAW_MEDIA_FIELD.updated_at]: updated_at,
});
const page_of = (has_next_page: boolean, ...raw_entries: unknown[]) => data_answer(raw_data_of_page(has_next_page, raw_entries));

async function build_stored_catalog(database: IDBDatabase, manga_time = STORED_TIME): Promise<void> {
  const build_answers = [
    latest_change_answer(STORED_TIME),
    highest_id_answer(MANGA_ID),
    page_of(false, media_at(ANIME_ID, STORED_TIME)),
    highest_id_answer(MANGA_ID),
    page_of(false, media_at(MANGA_ID, manga_time)),
  ];
  await build_catalog_locally({ database, progress: build_test_progress([]), ...scripted_request_options(answers_in_order(build_answers)) });
}

const test_on_built_catalog = tests_after_import(build_stored_catalog);

function start_update(database: IDBDatabase, choose_answer: answer_chooser, signal?: AbortSignal) {
  const { sent_requests, ...request_options } = scripted_request_options(choose_answer);
  return { sent_requests, update: update_catalog({ database, ...request_options, ...(signal === undefined ? {} : { signal }) }) };
}

/** The answers up to the ids of the second media type: the mark, then one change walk per type with nothing new for the first. */
const walk_answers = (sync_mark: number, ...changed_entries: unknown[]) => [
  latest_change_answer(sync_mark),
  page_of(true, ...changed_entries, media_at(UNCHANGED_ID, OLD_TIME)),
  highest_id_answer(MANGA_ID),
  page_of(false),
];

const changed_answers = answers_in_order([
  ...walk_answers(CHANGED_TIME, media_at(ANIME_ID, CHANGED_TIME)),
  highest_id_answer(NEW_ID),
  page_of(false, media_at(NEW_ID, CHANGED_TIME)),
  page_of(false),
  page_of(false),
]);

async function expect_stored_time(database: IDBDatabase, media_id: number, updated_at: number): Promise<void> {
  await expect(read_media_entry(database, media_id)).resolves.toMatchObject({ updated_at });
}

const expect_nothing_updated = (database: IDBDatabase): Promise<void> => expect_stored_time(database, ANIME_ID, STORED_TIME);

const TWO_WRITTEN: unknown = expect.objectContaining({ fetch_kind: 'complete', written_entry_count: 2 });
const REBUILD_NEEDED = { fetch_kind: 'rebuild_needed' };

const expect_outcome = (update: Promise<unknown>, outcome: unknown): Promise<void> => expect(update).resolves.toEqual(outcome);

describe('catalog update', () => {
  test_on_built_catalog('writes only changed and new entries and stops at the first older change', async (database) => {
    const { update, sent_requests } = start_update(database, changed_answers);
    await expect_outcome(update, TWO_WRITTEN);
    await expect_stored_time(database, ANIME_ID, CHANGED_TIME);
    await expect_stored_time(database, MANGA_ID, STORED_TIME);
    await expect_stored_time(database, NEW_ID, CHANGED_TIME);
    await expect(read_media_entry(database, UNCHANGED_ID)).resolves.toBeUndefined();
    const [, first_walk_request] = sent_requests.map(read_sent_body);
    expect(first_walk_request?.variables).toMatchObject({ sort: MEDIA_SORT.latest_change_first });
    expect(first_walk_request?.variables).not.toHaveProperty('mediaIds');
    await expect_sync_mark(database, CHANGED_TIME);
  });

  test('reads what changed during an earlier build, even when that build stored a much newer change', async () => {
    const long_build_database = await open_test_catalog_database();
    await build_stored_catalog(long_build_database, LATE_IN_BUILD_TIME);
    const changed_entries = [media_at(MANGA_ID, LATE_IN_BUILD_TIME), media_at(ANIME_ID, CHANGED_TIME)];
    const later_answers = [...walk_answers(LATE_IN_BUILD_TIME, ...changed_entries), highest_id_answer(MANGA_ID), page_of(false), page_of(false)];
    await expect_outcome(start_update(long_build_database, answers_in_order(later_answers)).update, TWO_WRITTEN);
    await expect_stored_time(long_build_database, ANIME_ID, CHANGED_TIME);
  });

  test_on_built_catalog('finds an entry that no change walk took, while it reads old ids again', async (database) => {
    const quiet_walks = [...walk_answers(STORED_TIME), highest_id_answer(MANGA_ID)];
    const recheck_answers = [page_of(false, media_at(UNCHANGED_ID, OLD_TIME)), page_of(false)];
    const { update } = start_update(database, answers_in_order([...quiet_walks, ...recheck_answers]));
    await expect_outcome(update, expect.objectContaining({ fetch_kind: 'complete' }));
    await expect_stored_time(database, UNCHANGED_ID, OLD_TIME);
  });

  test_on_built_catalog('keeps the old sync mark when the update fails after reading the new one', async (database) => {
    const { update } = start_update(database, answers_in_order([latest_change_answer(CHANGED_TIME)]));
    await expect(update).rejects.toBeInstanceOf(local_catalog_build_error);
    await expect_sync_mark(database, STORED_TIME);
  });

  test_on_built_catalog('keeps the old catalog when cancelled between requests', async (database) => {
    const controller = new AbortController();
    const { update, sent_requests } = start_update(
      database,
      (sent_count) => {
        controller.abort();
        return changed_answers(sent_count);
      },
      controller.signal,
    );
    await expect(update).rejects.toMatchObject({ name: 'AbortError' });
    expect(sent_requests).toHaveLength(1);
    await expect_nothing_updated(database);
  });

  test_on_built_catalog('excludes what it received and asks for a rebuild when one walk would exclude too much', async (database) => {
    const batch_ids = (batch_number: number) =>
      Array.from({ length: CHANGE_BATCH_SIZE }, (_, id_offset) => (batch_number - 1) * CHANGE_BATCH_SIZE + id_offset + 1);
    const endless_answers = (sent_count: number) =>
      sent_count === 1
        ? latest_change_answer(CHANGED_TIME)
        : page_of(true, ...batch_ids(sent_count - 1).map((media_id) => media_at(media_id, CHANGED_TIME)));
    const { update, sent_requests } = start_update(database, endless_answers);
    await expect_outcome(update, REBUILD_NEEDED);
    const [, , second_walk_request] = sent_requests.map(read_sent_body);
    expect(second_walk_request?.variables[MEDIA_PAGE_QUERY_VARIABLE.excluded_media_ids]).toEqual(batch_ids(1));
    expect(sent_requests).toHaveLength(MAXIMUM_CHANGE_WALK_MEDIA_COUNT / CHANGE_BATCH_SIZE + 1);
    await expect_nothing_updated(database);
  });

  test('asks for a rebuild without any request when there is no catalog', async () => {
    const { update, sent_requests } = start_update(await open_test_catalog_database(), changed_answers);
    await expect_outcome(update, REBUILD_NEEDED);
    expect(sent_requests).toHaveLength(0);
  });
});
