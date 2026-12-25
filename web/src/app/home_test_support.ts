import airing_answer_text from '../../../contracts/anilist/fixtures/airing_schedules.handwritten.json?raw';
import { vi } from 'vitest';
import { create_log_channel } from '../kernel';
import { replace_user_list } from '../slices/user_list';
import type { recommendation_summary_input } from '../slices/recommendations';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { ANILIST_ENTITY_ID_FIELD, MILLISECONDS_PER_SECOND, STORE_OPEN_STATUSES } from '../kernel';
import { answered_of, scripted_pipeline_of, test_token_expiring_at } from '../kernel/anilist_request/anilist_pipeline_outcome_test_support';
import { complete_sign_in, mark_sign_in_pending } from '../slices/account';
import { RAW_VIEWER_FIELD } from '../slices/account';
import { open_app_database } from './database';

export async function open_home_database(): Promise<IDBDatabase> {
  const opened_app = await open_app_database(new IDBFactory());
  if (opened_app.status === STORE_OPEN_STATUSES.ready) {
    return opened_app.database;
  }
  throw new Error('The home screen database was expected to open');
}

/** A summary with no figures: these tests read only the rankings. */
export const BARE_SUMMARY: recommendation_summary_input = {
  recommendation_error: null,
  novel_popularity_mode: null,
  manga_popularity_mode: null,
  anime_popularity_mode: null,
  weighted_score_mode: null,
};

/** A home database whose stored list is this person's and holds no entry. */
export async function open_home_database_with_list(user_name: string): Promise<IDBDatabase> {
  const database = await open_home_database();
  await replace_user_list(database, { username: user_name, user_updated_at: 0 }, []);
  return database;
}

/** AniList tokens carry their own expiry; this one ends an hour after the test file loads. */
const TOKEN_LIFETIME_SECONDS = 3600;
const SIGNED_IN_EXPIRY_SECONDS = Math.floor(Date.now() / MILLISECONDS_PER_SECOND) + TOKEN_LIFETIME_SECONDS;
export const SIGNED_IN_ACCESS_TOKEN = test_token_expiring_at(SIGNED_IN_EXPIRY_SECONDS);
export const HOME_VIEWER_NAME = 'signed viewer';

/** Completes a sign-in whose token stays valid for one hour from now. */
export async function sign_in(database: IDBDatabase): Promise<void> {
  await mark_sign_in_pending(database, Date.now());
  await complete_sign_in({
    database,
    pipeline: scripted_pipeline_of([answered_of({ [RAW_VIEWER_FIELD.viewer]: { [ANILIST_ENTITY_ID_FIELD]: 1, name: HOME_VIEWER_NAME } })]),
    page_fragment: `#access_token=${SIGNED_IN_ACCESS_TOKEN}&token_type=Bearer&expires_in=${String(TOKEN_LIFETIME_SECONDS)}`,
    now_milliseconds: Date.now(),
  });
}

/** A log channel whose entries a test can count. */
export function create_watched_log_channel() {
  const log_channel = create_log_channel();
  const on_log = vi.fn();
  log_channel.install_sink(on_log);
  return { log_channel, on_log };
}

export type scripted_outcome = Parameters<typeof scripted_pipeline_of>[0][number];

/** What an on-demand refresh needs, over a pipeline that answers once: the request and the log are watched. */
export function create_refreshing_inputs(database: Awaited<ReturnType<typeof open_home_database>>, outcome: scripted_outcome, now_milliseconds: () => number) {
  const pipeline = scripted_pipeline_of([outcome]);
  const send_request = vi.spyOn(pipeline, 'send_request');
  const { log_channel, on_log } = create_watched_log_channel();
  return { inputs: { database, account: { pipeline, now_milliseconds }, write_log: log_channel.write_log }, send_request, on_log };
}

/** An AniList answer to the airing query: one episode of media 1, far in the future. */
export const AIRING_ANSWER = JSON.parse(airing_answer_text) as object;
