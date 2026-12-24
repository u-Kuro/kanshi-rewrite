import 'fake-indexeddb/auto';
import { describe, expect, test } from 'vitest';
import { answers_in_order } from '../core/media_page_fetch_test_support';
import { MEDIA_TYPE_VALUES } from '../../../kernel';
import { CATALOG_FIRST_GENERATION, open_database_after_import, open_test_catalog_database, expect_active_generation, expect_sync_mark } from './catalog_store_test_support';
import { build_test_progress } from './initial_data_test_support';
import { local_catalog_build_error } from '../core/catalog_reading';
import { build_catalog_locally } from './local_catalog_build';
import { anime_answers, expect_built_entries, BUILD_SYNC_MARK, both_type_answers, empty_answers, scripted_request_options } from './local_catalog_build_test_support';

/** The first page: the sync mark and the highest id are asked before it. */
const CANCELLED_REQUEST_NUMBER = 3;

function build_from(database: IDBDatabase, answers: Parameters<typeof answers_in_order>[0], published: string[] = []) {
  return build_catalog_locally({
    database,
    ...scripted_request_options(answers_in_order(answers)),
    progress: build_test_progress(published),
  });
}

const open_built_catalog = (): Promise<IDBDatabase> =>
  open_database_after_import((opened_database) => build_from(opened_database, both_type_answers));

async function expect_first_catalog(database: IDBDatabase): Promise<void> {
  await expect_active_generation(database, CATALOG_FIRST_GENERATION);
  await expect_built_entries(database);
}

describe('local catalog build', () => {
  test('makes the pages of both media types readable and reports progress per id window', async () => {
    const empty_database = await open_test_catalog_database();
    const published: string[] = [];
    await expect(build_from(empty_database, both_type_answers, published)).resolves.toMatchObject({ generation: CATALOG_FIRST_GENERATION, degraded: false });
    await expect_first_catalog(empty_database);
    expect(published).toHaveLength(MEDIA_TYPE_VALUES.length);
    await expect_sync_mark(empty_database, BUILD_SYNC_MARK);
  });

  test('rejects and keeps the old catalog when cancelled between requests', async () => {
    const database = await open_built_catalog();
    const controller = new AbortController();
    const { pipeline, log_error_messages } = scripted_request_options(answers_in_order(both_type_answers));
    let sent_count = 0;
    const build = build_catalog_locally({
      database,
      log_error_messages,
      progress: build_test_progress([]),
      signal: controller.signal,
      pipeline: {
        send_request: (request) => {
          sent_count += 1;
          if (sent_count === CANCELLED_REQUEST_NUMBER) {
            controller.abort();
          }
          return pipeline.send_request(request);
        },
      },
    });
    // The reason exists only after the abort, so the rejection is awaited before the two are compared.
    const failure = await build.catch((caught: unknown) => caught);
    expect(failure).toBe(controller.signal.reason);
    await expect_first_catalog(database);
  });

  test.each([
    { failure: 'the sync mark is not answered', bad_answers: [] },
    { failure: 'a window fails', bad_answers: anime_answers },
    { failure: 'no entry arrives', bad_answers: empty_answers },
  ])('keeps the old catalog when $failure', async ({ bad_answers }) => {
    const database = await open_built_catalog();
    await expect(build_from(database, bad_answers)).rejects.toBeInstanceOf(local_catalog_build_error);
    await expect_first_catalog(database);
  });
});
