import { describe, expect, it } from 'vitest';
import * as valibot from 'valibot';
import manifest_fixture from '../../../../../contracts/fixtures/version_manifest.json';
import { APP_UPDATE_STATUS_AVAILABLE, APP_UPDATE_STATUS_CURRENT, APP_UPDATE_STATUS_REQUIRED, release_number_schema, resolve_label } from '../../../kernel';
import type { notice_run } from '../../../kernel';
import { NOTICE_OUTCOME_PRESENTED } from '../../../kernel/notices/notice_constants';
import { check_for_app_update } from './app_update_check';
import { answer_offline } from '../../../kernel/connectivity/answering_fetch_test_support';

async function check_from(installed_number: number, read_manifest: () => Promise<unknown>) {
  const messages: string[] = [];
  const recording_run: notice_run = {
    dispatch_notice: (dispatched_notice) => {
      messages.push(dispatched_notice.message);
      return NOTICE_OUTCOME_PRESENTED;
    },
  };
  const update_decision = await check_for_app_update({
    read_manifest,
    installed_release_number: valibot.parse(release_number_schema, installed_number),
    notice_run: recording_run,
  });
  return { status: update_decision?.status, messages };
}

const serve_fixture = () => Promise.resolve<unknown>(manifest_fixture);

describe('check_for_app_update', () => {
  it('stays silent when the installed release is the newest', async () => {
    expect(await check_from(manifest_fixture.release_number, serve_fixture)).toEqual({ status: APP_UPDATE_STATUS_CURRENT, messages: [] });
  });

  it('offers a reload when a newer release exists', async () => {
    expect(await check_from(manifest_fixture.minimum_release_number, serve_fixture)).toEqual({
      status: APP_UPDATE_STATUS_AVAILABLE,
      messages: [resolve_label('reload_for_update_available')],
    });
  });

  it('asks for a reload below the minimum release, also from a manifest with fields added later', async () => {
    const later_manifest = () => Promise.resolve<unknown>({ ...manifest_fixture, added_by_a_later_release: true });
    expect(await check_from(manifest_fixture.minimum_release_number - 1, later_manifest)).toEqual({
      status: APP_UPDATE_STATUS_REQUIRED,
      messages: [resolve_label('reload_for_update_required')],
    });
  });

  it.each([
    ['unreachable', answer_offline],
    ['unreadable', () => Promise.resolve<unknown>({ release_number: 'newest' })],
  ])('gives no decision and no notice for an %s manifest', async (_, read_manifest) => {
    expect(await check_from(manifest_fixture.release_number, read_manifest)).toEqual({ status: undefined, messages: [] });
  });
});
