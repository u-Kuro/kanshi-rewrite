import type { account_session_record } from './account_record';
import * as valibot from 'valibot';
import { finite_number_schema, MILLISECONDS_PER_SECOND, non_empty_string_schema, SECONDS_PER_MINUTE } from '../../../kernel';
import { FRAGMENT_PREFIX, LOGIN_PENDING_MINUTES, TOKEN_PAYLOAD_SEGMENT, TOKEN_SEGMENT_SEPARATOR } from './account_constants';

const redirect_fragment_schema = valibot.object({ access_token: non_empty_string_schema });
const token_claims_schema = valibot.object({ exp: valibot.pipe(finite_number_schema, valibot.minValue(0)) });

export interface received_token {
  readonly access_token: string;
  /** Null when the token payload cannot be read; a refused request then reports the expiry. */
  readonly expires_at_milliseconds: number | null;
}

/** For timing and display only, never trusted for security: the signature is not checked. */
function read_expiry_milliseconds(access_token: string): number | null {
  const payload_segment = access_token.split(TOKEN_SEGMENT_SEPARATOR)[TOKEN_PAYLOAD_SEGMENT] ?? '';
  try {
    const payload_text = atob(payload_segment.replaceAll('-', '+').replaceAll('_', '/'));
    const claims = valibot.safeParse(token_claims_schema, JSON.parse(payload_text));
    return claims.success ? Math.floor(claims.output.exp * MILLISECONDS_PER_SECOND) : null;
  } catch {
    return null;
  }
}

/** The token AniList put in the fragment of the redirect address, or undefined when the fragment holds none. */
export function read_redirect_token(page_fragment: string): received_token | undefined {
  const fragment_text = page_fragment.startsWith(FRAGMENT_PREFIX) ? page_fragment.slice(FRAGMENT_PREFIX.length) : page_fragment;
  const fragment = valibot.safeParse(redirect_fragment_schema, Object.fromEntries(new URLSearchParams(fragment_text)));
  if (!fragment.success) {
    return undefined;
  }
  const { access_token } = fragment.output;
  return { access_token, expires_at_milliseconds: read_expiry_milliseconds(access_token) };
}

export function is_token_expired(expires_at_milliseconds: number | null, now_milliseconds: number): boolean {
  return expires_at_milliseconds !== null && now_milliseconds >= expires_at_milliseconds;
}

/** A token is accepted only shortly after this app started a sign-in, which stands in for the state parameter AniList lacks. */
export function is_sign_in_pending(started_at_milliseconds: number | null, now_milliseconds: number): boolean {
  if (started_at_milliseconds === null) {
    return false;
  }
  const elapsed_milliseconds = now_milliseconds - started_at_milliseconds;
  return elapsed_milliseconds >= 0 && elapsed_milliseconds <= LOGIN_PENDING_MINUTES * SECONDS_PER_MINUTE * MILLISECONDS_PER_SECOND;
}

/** Whether someone is signed in with a token that can still be sent. */
export function is_live_session(session: account_session_record | null, now_milliseconds: number): session is account_session_record {
  return session !== null && !is_token_expired(session.expires_at_milliseconds, now_milliseconds);
}
