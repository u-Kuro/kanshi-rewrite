import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { MILLISECONDS_PER_SECOND, RESPONSE_CLASS_AUTHENTICATION_FAILED } from '../../../kernel';
import { answered_of, failed_of, scripted_pipeline_of } from '../../../kernel/anilist_request/anilist_pipeline_outcome_test_support';
import { open_test_database } from '../../../kernel/storage/storage_test_support';
import { airing_answer_of } from '../core/airing_test_support';
import type { airing_schedule_record } from '../core/airing_schedule_record';
import { refresh_airing_schedules } from './airing_refresh';
import { create_airing_store, read_airing_rows, replace_airing_rows } from './airing_store';
import type { database_case } from '../../../kernel/storage/storage_test_support';

const FIRST_MEDIA = 10;
const SECOND_MEDIA = 20;
const FIRST_EPISODE = 1;
const SECOND_EPISODE = 2;
const THIRD_EPISODE = 3;
const AIRED = 500;
const NOW_SECONDS = 1000;
const NOW_MS = NOW_SECONDS * MILLISECONDS_PER_SECOND;
const SOON = 2000;
const LATER = 3000;
const MOVED = 4000;
const FAR = 9000;
const SCHEDULE_ID_STRIDE = 100;

function episode_of(media_id: number, episode: number, airing_at_seconds: number): airing_schedule_record {
  return { schedule_id: media_id * SCHEDULE_ID_STRIDE + episode, media_id, episode, airing_at_seconds };
}

const FIRST_EPISODE_SOON = episode_of(FIRST_MEDIA, FIRST_EPISODE, SOON);

/** A test that starts with its own empty database. */
function database_test(title: string, run_case: database_case): void {
  test(title, async () => {
    await run_case(await open_test_database(create_airing_store));
  });
}

async function apply_fetch(database: IDBDatabase, schedule_records: airing_schedule_record[], scope = {}): Promise<void> {
  await replace_airing_rows(database, { schedule_records, scope, fetched_at_ms: NOW_MS });
}

function summary_of(record: airing_schedule_record, moved_from_seconds: number | null) {
  return [record.media_id, record.episode, record.airing_at_seconds, moved_from_seconds];
}

async function expect_summaries(database: IDBDatabase, summaries: ReturnType<typeof summary_of>[]): Promise<void> {
  const rows = await read_airing_rows(database);
  expect(rows.map((row) => summary_of(row, row.moved_from_seconds))).toEqual(summaries);
}

async function expect_unmoved(database: IDBDatabase, records: airing_schedule_record[]): Promise<void> {
  await expect_summaries(database, records.map((record) => summary_of(record, null)));
}

database_test('episodes of one second are all kept, and a later episode may air before an earlier one', async (database) => {
  const first_episode_later = episode_of(FIRST_MEDIA, FIRST_EPISODE, LATER);
  const second_episode_soon = episode_of(FIRST_MEDIA, SECOND_EPISODE, SOON);
  const third_episode_soon = episode_of(FIRST_MEDIA, THIRD_EPISODE, SOON);
  await apply_fetch(database, [first_episode_later, second_episode_soon, third_episode_soon]);
  await expect_unmoved(database, [second_episode_soon, third_episode_soon, first_episode_later]);
});

database_test('a moved episode keeps its earlier time through later fetches', async (database) => {
  const moved_episode = episode_of(FIRST_MEDIA, FIRST_EPISODE, MOVED);
  for (const fetched_record of [FIRST_EPISODE_SOON, moved_episode, moved_episode]) {
    await apply_fetch(database, [fetched_record]);
  }
  await expect_summaries(database, [summary_of(moved_episode, SOON)]);
});

database_test('an unlisted upcoming episode goes; aired rows and rows outside the scope stay', async (database) => {
  const aired_episode = episode_of(FIRST_MEDIA, FIRST_EPISODE, AIRED);
  const upcoming_episode = episode_of(FIRST_MEDIA, SECOND_EPISODE, SOON);
  const far_episode = episode_of(FIRST_MEDIA, THIRD_EPISODE, FAR);
  const other_media_episode = episode_of(SECOND_MEDIA, FIRST_EPISODE, SOON);
  await apply_fetch(database, [aired_episode, upcoming_episode, far_episode, other_media_episode]);
  await apply_fetch(database, [], { media_ids: [FIRST_MEDIA], airing_before_seconds: LATER });
  await expect_unmoved(database, [aired_episode, other_media_episode, far_episode]);
  await apply_fetch(database, []);
  await expect_unmoved(database, [aired_episode]);
});

database_test('a refresh stores a completed fetch and a failed one changes nothing', async (database) => {
  const pipeline = scripted_pipeline_of([
    answered_of(airing_answer_of([FIRST_EPISODE_SOON])),
    failed_of(RESPONSE_CLASS_AUTHENTICATION_FAILED),
  ]);
  const options = { database, pipeline, log_error_messages: () => undefined, now_ms: () => NOW_MS };
  const refresh = () => refresh_airing_schedules(options);
  await refresh();
  await refresh();
  await expect_unmoved(database, [FIRST_EPISODE_SOON]);
});
