import { expect } from 'vitest';
import { read_media_entry } from './catalog_record_readers';
import { create_pipeline_over, create_recording_transport } from '../core/media_page_fetch_test_support';
import type { answer_chooser } from '../core/media_page_fetch_test_support';
import { data_answer, highest_id_answer, latest_change_answer } from '../core/media_page_fetch_test_support';
import { raw_data_of_page, raw_mixed_media_with_id } from '../core/media_page_fixtures_test_support';

const HIGHEST_ID = 5;
export const ANIME_MEDIA_ID = 1;
export const MANGA_MEDIA_ID = 3;

function page_answer(raw_entries: readonly unknown[]) {
  return data_answer(raw_data_of_page(false, raw_entries));
}

export const BUILD_SYNC_MARK = 1_600_000_000;
const sync_mark_answer = latest_change_answer(BUILD_SYNC_MARK);
const anime_type_answers = [highest_id_answer(HIGHEST_ID), page_answer([raw_mixed_media_with_id(ANIME_MEDIA_ID)])];
const manga_type_answers = [highest_id_answer(HIGHEST_ID), page_answer([raw_mixed_media_with_id(MANGA_MEDIA_ID)])];
const empty_type_answers = [highest_id_answer(HIGHEST_ID), page_answer([])];

/** A build that ends after the first media type, because the next request is not answered. */
export const anime_answers = [sync_mark_answer, ...anime_type_answers];
/** For a run with a last media id, which does not ask for the highest one. */
export const limited_both_type_answers = [sync_mark_answer, page_answer([raw_mixed_media_with_id(ANIME_MEDIA_ID)]), page_answer([raw_mixed_media_with_id(MANGA_MEDIA_ID)])];
export const both_type_answers = [...anime_answers, ...manga_type_answers];
export const empty_answers = [sync_mark_answer, ...empty_type_answers, ...empty_type_answers];

/** A real request pipeline over scripted answers, with what it sent. */
export function scripted_request_options(choose_answer: answer_chooser) {
  const { transport, sent_requests } = create_recording_transport(choose_answer);
  return { pipeline: create_pipeline_over(transport), log_error_messages: () => undefined, sent_requests };
}

export async function expect_built_entries(database: IDBDatabase): Promise<void> {
  for (const media_id of [ANIME_MEDIA_ID, MANGA_MEDIA_ID]) {
    expect(await read_media_entry(database, media_id)).toMatchObject({ media_id });
  }
}
