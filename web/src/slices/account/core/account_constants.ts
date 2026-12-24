import { WEB_APP_ADDRESSES } from '../../../kernel';

export const ANILIST_AUTHORIZE_URL = 'https://anilist.co/api/v2/oauth/authorize';
export const AUTHORIZE_CLIENT_PARAMETER = 'client_id';
export const AUTHORIZE_RESPONSE_PARAMETER = 'response_type';
export const AUTHORIZE_RESPONSE_TOKEN = 'token';
export const LOGIN_PENDING_MINUTES = 10;
export const REAUTHENTICATION_CAUSE = 'reauthentication';
export const TOKEN_SEGMENT_SEPARATOR = '.';
export const TOKEN_PAYLOAD_SEGMENT = 1;
export const FRAGMENT_PREFIX = '#';

/**
 * One AniList application per web host: an application has one redirect address, and the implicit grant request sends
 * only the client id. redirect_url is what gets registered; client_id stays null until the user has registered it.
 */
export const ACCOUNT_WEB_HOSTS = [
  { host_name: 'vercel', redirect_url: WEB_APP_ADDRESSES.vercel, client_id: '60608' },
  { host_name: 'github_pages', redirect_url: WEB_APP_ADDRESSES.github_pages, client_id: '61198' },
  { host_name: 'localhost', redirect_url: 'http://localhost:5173/', client_id: null },
] as const;

/** How complete_sign_in ended. */
export const SIGN_IN_OUTCOME = { signed_in: 'signed_in', ignored: 'sign_in_ignored', failed: 'sign_in_failed' } as const;
