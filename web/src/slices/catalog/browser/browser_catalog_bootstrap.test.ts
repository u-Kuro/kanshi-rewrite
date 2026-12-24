import type { file_fetch } from '../../../kernel';
import 'fake-indexeddb/auto';
import { describe, expect, test } from 'vitest';
import { CONNECTIVITY_ONLINE_VIA_OWN_HOST } from '../../../kernel';
import { BOOTSTRAP_RESULT_KINDS } from '../core/catalog_bootstrap_constants';
import { VALID_MEDIA_ENTRY_RECORD } from '../core/media_entry_fixtures_test_support';
import { answers_in_order, create_pipeline_over, create_recording_transport } from '../core/media_page_fetch_test_support';
import { bootstrap_browser_catalog } from './browser_catalog_bootstrap';
import { read_media_entry } from './catalog_record_readers';
import { open_test_catalog_database } from './catalog_store_test_support';
import { answer_with } from '../../../kernel/connectivity/answering_fetch_test_support';
import { build_initial_data_stream, NOT_FOUND_STATUS, ONE_ENTRY_FILE } from './initial_data_test_support';
import { ANIME_MEDIA_ID, both_type_answers } from './local_catalog_build_test_support';

const FIRST_MIRROR = 'https://first.example/data';
const SECOND_MIRROR = 'https://second.example/data';
const MIRRORS = { compiled_mirrors: [FIRST_MIRROR], learned_mirrors: [SECOND_MIRROR] };

async function bootstrap_with(fetch_file: file_fetch) {
  const database = await open_test_catalog_database();
  const result = await bootstrap_browser_catalog({
    database,
    fetch_file,
    pipeline: create_pipeline_over(create_recording_transport(answers_in_order(both_type_answers)).transport),
    mirror_sources: MIRRORS,
    check_connection: () => Promise.resolve({ result_kind: CONNECTIVITY_ONLINE_VIA_OWN_HOST, answered_url: FIRST_MIRROR }),
    read_clock_milliseconds: () => 0,
    show_status_text: () => undefined,
    log_error_messages: () => undefined,
  });
  return { database, result };
}

describe('browser catalog bootstrap', () => {
  test.each([
    {
      outcome: 'builds the catalog from AniList when no mirror has the file',
      fetch_file: answer_with(null, NOT_FOUND_STATUS),
      expected_result: {
        result_kind: BOOTSTRAP_RESULT_KINDS.built_locally,
        failed_steps: [{ step_source: FIRST_MIRROR }, { step_source: SECOND_MIRROR }],
      },
      expected_entry: { media_id: ANIME_MEDIA_ID },
    },
    {
      outcome: 'takes the file of the first mirror that has it',
      fetch_file: answer_with(build_initial_data_stream(ONE_ENTRY_FILE)),
      expected_result: { result_kind: BOOTSTRAP_RESULT_KINDS.loaded_from_mirror, step_source: FIRST_MIRROR },
      expected_entry: VALID_MEDIA_ENTRY_RECORD,
    },
  ])('$outcome', async ({ fetch_file, expected_result, expected_entry }) => {
    const { database, result } = await bootstrap_with(fetch_file);
    expect(result).toMatchObject(expected_result);
    expect(await read_media_entry(database, expected_entry.media_id)).toMatchObject(expected_entry);
  });
});
