import * as valibot from 'valibot';
import { https_url_schema } from '../contracts/contract_primitives';
import { ANILIST_GRAPHQL_URL, HTTPS_PROTOCOL } from './anilist_request_constants';

export interface endpoint_request {
  /** The address the version manifest may carry; null when the manifest names none. */
  readonly manifest_endpoint_url: string | null;
  readonly carries_access_token: boolean;
}

/**
 * A request with a token always goes to the compiled-in AniList address, so a bad manifest cannot steal a token.
 * Only anonymous requests may follow a manifest address, and only an https one (architecture.md 17.3, host change).
 */
export function resolve_endpoint_url(request: endpoint_request): string {
  if (request.carries_access_token || request.manifest_endpoint_url === null) {
    return ANILIST_GRAPHQL_URL;
  }
  return valibot.is(https_url_schema, request.manifest_endpoint_url) ? request.manifest_endpoint_url : ANILIST_GRAPHQL_URL;
}

function parse_https_origin(url_text: string): string | null {
  try {
    const parsed_url = new URL(url_text);
    return parsed_url.protocol === HTTPS_PROTOCOL ? parsed_url.origin : null;
  } catch {
    return null;
  }
}

/** A redirect is followed only inside the same https origin; anything else is refused (T6). */
export function is_redirect_allowed(request_url: string, redirect_url: string): boolean {
  const request_origin = parse_https_origin(request_url);
  return request_origin !== null && request_origin === parse_https_origin(redirect_url);
}
