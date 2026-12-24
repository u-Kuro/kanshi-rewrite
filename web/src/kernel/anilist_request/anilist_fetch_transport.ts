import { is_redirect_allowed } from './anilist_endpoint_policy';
import {
  BEARER_SCHEME,
  FETCH_CREDENTIALS_OMITTED,
  FETCH_METHOD_POST,
  HEADER_ACCEPT,
  HEADER_AUTHORIZATION,
  HEADER_CONTENT_TYPE,
  JSON_MEDIA_TYPE,
  REFUSED_REDIRECT_MESSAGE,
} from './anilist_fetch_transport_constants';
import type { anilist_transport } from './anilist_pipeline_contract';

/** The part of fetch the transport uses; the window's and a worker's fetch both fit. */
export type fetch_sender = (request_url: string, settings: RequestInit) => Promise<Response>;

function build_request_headers(access_token: string | null): Headers {
  const request_headers = new Headers({ [HEADER_ACCEPT]: JSON_MEDIA_TYPE, [HEADER_CONTENT_TYPE]: JSON_MEDIA_TYPE });
  if (access_token !== null) {
    request_headers.set(HEADER_AUTHORIZATION, `${BEARER_SCHEME} ${access_token}`);
  }
  return request_headers;
}

/** The web transport. A redirected answer counts only from the origin that was asked (architecture.md 17.3, T6). */
export function create_fetch_anilist_transport(send_fetch: fetch_sender): anilist_transport {
  return async (request) => {
    const response = await send_fetch(request.url, {
      method: FETCH_METHOD_POST,
      headers: build_request_headers(request.access_token),
      body: request.body_text,
      credentials: FETCH_CREDENTIALS_OMITTED,
      signal: request.signal ?? null,
    });
    if (response.redirected && !is_redirect_allowed(request.url, response.url)) {
      throw new Error(REFUSED_REDIRECT_MESSAGE);
    }
    return { status: response.status, headers: response.headers, body_text: await response.text() };
  };
}
