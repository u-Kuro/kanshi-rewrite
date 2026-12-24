import * as valibot from 'valibot';
import type { anilist_question_options } from '../../../kernel';
import { is_tag_collection_due, request_tag_collection, tag_collection_schema } from '../core/tag_collection';
import type { tag_collection } from '../core/tag_collection';
import { read_catalog_tag_collection, write_catalog_tag_collection } from './catalog_store';

export interface tag_collection_refresh_options extends anilist_question_options {
  readonly database: IDBDatabase;
  readonly now_milliseconds: () => number;
}

/** A missing, damaged or newer-format copy reads as absent, so it is fetched again. */
async function read_tag_collection(database: IDBDatabase): Promise<tag_collection | undefined> {
  const stored = await read_catalog_tag_collection(database);
  const checked = valibot.safeParse(tag_collection_schema, stored);
  return checked.success ? checked.output : undefined;
}

async function refresh_tag_collection(options: tag_collection_refresh_options, shown_tag_names: readonly string[]): Promise<tag_collection | undefined> {
  const stored = await read_tag_collection(options.database);
  const now_milliseconds = options.now_milliseconds();
  if (!is_tag_collection_due(stored, shown_tag_names, now_milliseconds)) {
    return stored;
  }
  const fetched = await request_tag_collection(options, now_milliseconds);
  if (fetched === undefined) {
    return stored;
  }
  await write_catalog_tag_collection(options.database, fetched);
  return fetched;
}

/** A screen that shows tags calls the returned function; calls made while one runs share it. */
export function create_tag_collection_refresher(options: tag_collection_refresh_options) {
  let running_refresh: Promise<tag_collection | undefined> | undefined;
  return (shown_tag_names: readonly string[]): Promise<tag_collection | undefined> => {
    running_refresh ??= refresh_tag_collection(options, shown_tag_names).finally(() => {
      running_refresh = undefined;
    });
    return running_refresh;
  };
}
