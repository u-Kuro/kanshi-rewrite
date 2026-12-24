import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import * as valibot from 'valibot';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { LINE_FEED, MEDIA_TYPE_VALUES, release_label_schema, release_number_schema } from '../../../kernel';
import { MAXIMUM_CHANGE_WALK_MEDIA_COUNT } from '../core/media_page_fetch_constants';
import { MEDIA_PAGE_QUERY } from '../core/media_page_query';
import { create_pipeline_over } from '../core/media_page_fetch_test_support';
import { FULL_BUILD_REASON } from './catalog_build_constants';
import { make_test_directory, remove_test_directory } from './catalog_build_file_test_support';
import { create_fake_anilist, type fake_media } from './catalog_build_fake_anilist_test_support';
import { build_catalog_file, type catalog_file_build_options } from './catalog_build_file';

const [ANIME = '', MANGA = ''] = MEDIA_TYPE_VALUES;
const PUBLISHED_TIME = 1_700_000_000;
const TIME_STEP = 1_000_000;
const LONG_BEFORE = PUBLISHED_TIME - TIME_STEP;
const CHANGED_TIME = PUBLISHED_TIME + TIME_STEP;
const SAME_MONTH_LABEL = '2026.12.23.06.00';
const NEXT_MONTH_LABEL = '2027.01.03.03.17';
const CHANGED_ANIME_ID = 1;
const KEPT_ANIME_ID = 2;
const CHANGED_MANGA_ID = 3;
const NEW_ANIME_ID = 4;
const FIRST_EPISODE_COUNT = 1;
const MORE_EPISODE_COUNT = 2;

function media_of(media_id: number, media_type: string, updated_at: number): fake_media {
  return { media_id, media_type, updated_at, episodes: FIRST_EPISODE_COUNT };
}

/** The same media after AniList changed it. */
function changed_copy(media: fake_media): fake_media {
  return { ...media, updated_at: CHANGED_TIME, episodes: MORE_EPISODE_COUNT };
}

const changing_anime = media_of(CHANGED_ANIME_ID, ANIME, PUBLISHED_TIME);
const kept_anime = media_of(KEPT_ANIME_ID, ANIME, LONG_BEFORE);
const changing_manga = media_of(CHANGED_MANGA_ID, MANGA, PUBLISHED_TIME);
const published_media = [changing_anime, kept_anime, changing_manga];
/** Two records changed and one new since the published build. */
const changed_media = [changed_copy(changing_anime), kept_anime, changed_copy(changing_manga), media_of(NEW_ANIME_ID, ANIME, CHANGED_TIME)];

let build_folder = '';
let published_path = '';

type build_changes = Partial<Pick<catalog_file_build_options, 'previous_file_path' | 'last_media_id' | 'log_error_messages' | 'release_label'>>;

function label_of(label_text: string) {
  return valibot.parse(release_label_schema, label_text);
}

/** Builds into its own folder from a fake AniList that holds the listed media. */
async function build_from(media_list: readonly fake_media[], folder: string, changes: build_changes = {}) {
  const { transport, asked_media_ids } = create_fake_anilist(media_list);
  const result = await build_catalog_file({
    pipeline: create_pipeline_over(transport),
    output_directory: path.join(build_folder, folder),
    log_error_messages: () => undefined,
    release_label: label_of(SAME_MONTH_LABEL),
    written_by_release_number: valibot.parse(release_number_schema, 1),
    ...changes,
  });
  return { ...result, asked_media_ids };
}

/** Builds with the published file as the earlier build. */
function build_over_published(folder: string, changes: build_changes = {}, media_list: readonly fake_media[] = changed_media) {
  return build_from(media_list, folder, { previous_file_path: published_path, ...changes });
}

async function read_file_text(file_path: string): Promise<string> {
  return gunzipSync(await readFile(file_path)).toString();
}

afterEach(() => remove_test_directory(build_folder));

beforeEach(async () => {
  build_folder = await make_test_directory();
  ({ file_path: published_path } = await build_from(published_media, 'published'));
});

describe('incremental catalog build', () => {
  test('equals a full build of the same data and asks only for ids above the published ones', async () => {
    const updated = await build_over_published('updated');
    const rebuilt = await build_from(changed_media, 'rebuilt');
    expect([updated.full_build_reason, rebuilt.full_build_reason]).toEqual([null, FULL_BUILD_REASON.no_previous_file]);
    expect(await read_file_text(updated.file_path)).toBe(await read_file_text(rebuilt.file_path));
    expect(Math.min(...updated.asked_media_ids)).toBe(NEW_ANIME_ID);
  });

  test('reads everything for a missing file, a limited run and the first build of a month', async () => {
    const missing = await build_from(changed_media, 'missing', { previous_file_path: path.join(build_folder, 'none') });
    const limited = await build_over_published('limited', { last_media_id: NEW_ANIME_ID });
    const next_month = await build_over_published('month', { release_label: label_of(NEXT_MONTH_LABEL) });
    expect([missing, limited, next_month].map((built) => built.full_build_reason)).toEqual([
      FULL_BUILD_REASON.no_previous_file,
      FULL_BUILD_REASON.limited_run,
      FULL_BUILD_REASON.new_month,
    ]);
  });

  test('reads everything when the earlier file is damaged, and says why', async () => {
    const messages: string[] = [];
    await writeFile(published_path, 'not gzip');
    const built = await build_over_published('damaged', {
      log_error_messages: (error_messages) => messages.push(...error_messages),
    });
    expect(built.full_build_reason).toBe(FULL_BUILD_REASON.unusable_previous_file);
    expect(messages).toHaveLength(1);
  });

  test('reads everything when the earlier file came from another query revision', async () => {
    const [header_line = '', ...record_lines] = (await read_file_text(published_path)).split(LINE_FEED);
    const header = { ...(JSON.parse(header_line) as object), query_revision: MEDIA_PAGE_QUERY.query_revision + 1 };
    await writeFile(published_path, gzipSync([JSON.stringify(header), ...record_lines].join(LINE_FEED)));
    const built = await build_over_published('revision');
    expect(built.full_build_reason).toBe(FULL_BUILD_REASON.changed_query);
  });

  test('reads everything when more changed than AniList lets one listing reach', async () => {
    const many_media = Array.from({ length: MAXIMUM_CHANGE_WALK_MEDIA_COUNT + 1 }, (_, position) => media_of(position + 1, ANIME, CHANGED_TIME));
    const all_media = [...many_media, media_of(many_media.length + 1, MANGA, CHANGED_TIME)];
    const built = await build_over_published('many', {}, all_media);
    expect(built.full_build_reason).toBe(FULL_BUILD_REASON.too_many_changes);
    expect(built.record_counts).toMatchObject({ media_entry: all_media.length });
  });
});
