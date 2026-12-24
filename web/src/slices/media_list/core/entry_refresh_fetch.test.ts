import { describe, expect, it } from 'vitest';
import { RESPONSE_CLASS_DATA } from '../../../kernel';
import type { anilist_request_pipeline } from '../../../kernel';
import answers_text from '../../../../../contracts/anilist/fixtures/entry_refresh.handwritten.json?raw';
import { ENTRY_REFRESH_FETCH_KIND, ENTRY_REFRESH_QUERY_VARIABLE } from './entry_refresh_constants';
import { fetch_entry_refresh } from './entry_refresh_fetch';

type sent_request = Parameters<anilist_request_pipeline['send_request']>[0];
type request_outcome = Awaited<ReturnType<anilist_request_pipeline['send_request']>>;

const answers = JSON.parse(answers_text) as { readonly signed_in: object; readonly signed_out: object };
const LISTED_MEDIA_ID = 11;
const UNLISTED_MEDIA_ID = 12;
const ANSWERED_AIRED_EPISODE = 7;

async function refresh_with(outcome: object, access_token: string | null) {
  const sent_requests: sent_request[] = [];
  const pipeline: anilist_request_pipeline = {
    send_request: (request) => {
      sent_requests.push(request);
      return Promise.resolve({ error_messages: [], degraded: false, ...outcome } as unknown as request_outcome);
    },
  };
  const result = await fetch_entry_refresh({ pipeline, media_ids: [LISTED_MEDIA_ID, UNLISTED_MEDIA_ID], access_token });
  return { result, sent_requests };
}

const refresh_answered = (answered_data: object, access_token: string | null) => refresh_with({ outcome_kind: RESPONSE_CLASS_DATA, answered_data }, access_token);

const sent_as = (access_token: string | null) => [{ access_token, query_variables: { [ENTRY_REFRESH_QUERY_VARIABLE.is_signed_in]: access_token !== null } }];

describe('entry refresh fetch', () => {
  it('reads patches and list entries, and names the media that are not listed', async () => {
    const { result, sent_requests } = await refresh_answered(answers.signed_in, 'token');
    expect(result).toMatchObject({
      fetch_kind: ENTRY_REFRESH_FETCH_KIND.refreshed,
      patches: [{ media_id: LISTED_MEDIA_ID, release_status: 'FINISHED', popularity: 500 }, { media_id: UNLISTED_MEDIA_ID }],
      list_entries: [{ media_id: LISTED_MEDIA_ID, list_status: 'CURRENT', score: 80 }],
      unlisted_media_ids: [UNLISTED_MEDIA_ID],
    });
    expect(sent_requests).toMatchObject(sent_as('token'));
  });

  it('patches the last aired episode only when the answer carries it', async () => {
    const { result } = await refresh_answered(answers.signed_in, 'token');
    const patches = 'patches' in result ? result.patches : [];
    expect(patches.map((patch) => patch.previous_aired_episode)).toEqual([ANSWERED_AIRED_EPISODE, undefined]);
    expect(patches.map((patch) => 'previous_aired_episode' in patch)).toEqual([true, false]);
  });

  it('says nothing about the list when signed out', async () => {
    const signed_out = await refresh_answered(answers.signed_out, null);
    expect(signed_out.result).toMatchObject({ list_entries: [], unlisted_media_ids: [] });
    expect(signed_out.sent_requests).toMatchObject(sent_as(null));
  });

  it('fails without data when the request fails or the answer is not a page', async () => {
    const refused = await refresh_with({ outcome_kind: 'outage' }, null);
    const unreadable = await refresh_answered({}, null);
    expect([refused.result.fetch_kind, unreadable.result.fetch_kind]).toEqual([ENTRY_REFRESH_FETCH_KIND.failed, ENTRY_REFRESH_FETCH_KIND.failed]);
  });
});
