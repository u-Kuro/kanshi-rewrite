import { describe, expect, it } from 'vitest';
import { MILLISECONDS_PER_SECOND, SECONDS_PER_MINUTE } from '../../../kernel';
import { test_token_expiring_at } from '../../../kernel/anilist_request/anilist_pipeline_outcome_test_support';
import { LOGIN_PENDING_MINUTES } from './account_constants';
import { is_sign_in_pending, is_token_expired, read_redirect_token } from './access_token';

const EXPIRY_SECONDS = 2_000_000_000;
const EXPIRY_MILLISECONDS = 2_000_000_000_000;
const STARTED_AT = 1_000_000;
const PENDING_MILLISECONDS = LOGIN_PENDING_MINUTES * SECONDS_PER_MINUTE * MILLISECONDS_PER_SECOND;

const fixture_token = test_token_expiring_at(EXPIRY_SECONDS);

describe('access token', () => {
  it('reads the token and its expiry from a redirect fragment', () => {
    const fragment = `#access_token=${fixture_token}&token_type=Bearer&expires_in=31536000`;
    expect(read_redirect_token(fragment)).toEqual({ access_token: fixture_token, expires_at_milliseconds: EXPIRY_MILLISECONDS });
  });

  it('keeps a token whose payload cannot be read, with an unknown expiry', () => {
    expect(read_redirect_token('#access_token=opaque')).toEqual({ access_token: 'opaque', expires_at_milliseconds: null });
  });

  it('finds no token in another fragment', () => {
    expect(['', '#', '#access_token=', '#section'].map(read_redirect_token)).toEqual([undefined, undefined, undefined, undefined]);
  });

  it('detects an expired token from its expiry time on', () => {
    expect([EXPIRY_MILLISECONDS - 1, EXPIRY_MILLISECONDS].map((now) => is_token_expired(EXPIRY_MILLISECONDS, now))).toEqual([false, true]);
    expect(is_token_expired(null, EXPIRY_MILLISECONDS)).toBe(false);
  });

  it('accepts a sign-in only inside the pending window', () => {
    const readings = [STARTED_AT - 1, STARTED_AT, STARTED_AT + PENDING_MILLISECONDS, STARTED_AT + PENDING_MILLISECONDS + 1];
    expect(readings.map((now) => is_sign_in_pending(STARTED_AT, now))).toEqual([false, true, true, false]);
    expect(is_sign_in_pending(null, STARTED_AT)).toBe(false);
  });
});
