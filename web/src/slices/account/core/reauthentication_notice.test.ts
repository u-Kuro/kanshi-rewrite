import { describe, expect, test, vi } from 'vitest';
import { RESPONSE_CLASS_AUTHENTICATION_FAILED, resolve_label } from '../../../kernel';
import { failed_of, scripted_pipeline_of } from '../../../kernel/anilist_request/anilist_pipeline_outcome_test_support';
import { create_notice_dispatcher } from '../../../kernel/notices/notice_dispatcher';
import { create_noticed_reauthentication_state, watch_refused_tokens } from './reauthentication_notice';
import { VIEWER_QUERY } from './viewer_query';

const TOLD_AGAIN_COUNT = 2;

describe('create_noticed_reauthentication_state', () => {
  test('shows one notice until cleared, then may show it again', () => {
    const present_notice = vi.fn();
    const notices = create_notice_dispatcher({ present_notice, is_cause_relevant_to_user: () => true });
    const reauthentication = create_noticed_reauthentication_state(notices);
    reauthentication.require_reauthentication();
    reauthentication.require_reauthentication();
    expect(present_notice).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ message: resolve_label('reauthentication_notice') }));
    reauthentication.clear_reauthentication();
    reauthentication.require_reauthentication();
    expect(present_notice).toHaveBeenCalledTimes(TOLD_AGAIN_COUNT);
  });
});

describe('watch_refused_tokens', () => {
  const request = { request_kind: 'refused_token_test', variant_ladder: VIEWER_QUERY.variant_ladder, query_variables: {}, manifest_endpoint_url: null };

  test('asks for a new sign-in only when a request that carried the token is refused', async () => {
    const require_reauthentication = vi.fn();
    const refused = failed_of(RESPONSE_CLASS_AUTHENTICATION_FAILED);
    const pipeline = watch_refused_tokens(scripted_pipeline_of([refused, refused]), { require_reauthentication });
    await pipeline.send_request({ ...request, access_token: null });
    expect(require_reauthentication).not.toHaveBeenCalled();
    await pipeline.send_request({ ...request, access_token: 'refused_token' });
    expect(require_reauthentication).toHaveBeenCalledOnce();
  });
});
