import { HTTP_STATUS_OK } from '../anilist_request/anilist_request_constants';

/** A fetch stand-in that gives every request the same answer. */
export function answer_with(body: BodyInit | null, status = HTTP_STATUS_OK): () => Promise<Response> {
  return () => Promise.resolve(new Response(body, { status }));
}

const UNREACHABLE_FAILURE_TEXT = 'network unreachable';

/** A fetch stand-in for a device without a network. */
export function answer_offline(): Promise<Response> {
  return Promise.reject(new Error(UNREACHABLE_FAILURE_TEXT));
}
