import type { anilist_request_pipeline } from './anilist_request_pipeline';

type pipeline_request = Parameters<anilist_request_pipeline['send_request']>[0];

/** A request that carries no account token and goes to the built-in endpoint. */
export function build_anonymous_request(
  request_kind: string,
  variant_ladder: pipeline_request['variant_ladder'],
  query_variables: pipeline_request['query_variables'],
): pipeline_request {
  return { request_kind, variant_ladder, query_variables, access_token: null, manifest_endpoint_url: null };
}
