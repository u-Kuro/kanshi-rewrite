import { flush } from 'solid-js';
import { beforeEach, describe, expect, it } from 'vitest';
import manifest_text from '../../../contracts/fixtures/version_manifest.json?raw';
import { create_browser_key_value_storage, resolve_label, type file_fetch } from '../kernel';
import { create_app_update_start } from './app_update_start';
import { create_notice_board } from './notice_board';
import { APP_RELEASE_IDENTITY } from './release_identity';

const newer_manifest = { ...JSON.parse(manifest_text), release_number: APP_RELEASE_IDENTITY.written_by_release_number + 1, minimum_release_number: 1 };

async function start_with(fetch_file: file_fetch) {
  const board = create_notice_board();
  const start = create_app_update_start({ fetch_file, manifest_storage: create_browser_key_value_storage(window.localStorage), notices: board.notices });
  const decision = await start();
  flush();
  return { decision, shown_messages: board.shown_notices().map((shown_notice) => shown_notice.message) };
}

describe('the update notice at startup', () => {
  beforeEach(() => window.localStorage.clear());

  it('says that a newer release exists', async () => {
    const { shown_messages } = await start_with(() => Promise.resolve(new Response(JSON.stringify(newer_manifest))));
    expect(shown_messages).toEqual([resolve_label('reload_for_update_available')]);
  });

  it('stays silent when no address answers and none ever did', async () => {
    const { decision, shown_messages } = await start_with(() => Promise.reject(new Error('offline')));
    expect(decision).toBeUndefined();
    expect(shown_messages).toEqual([]);
  });
});
