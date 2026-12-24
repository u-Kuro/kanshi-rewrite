import {
  build_anonymous_request,
  QUERY_VARIANT_LABEL_CURRENT,
  RESPONSE_CLASS_DATA,
  type anilist_request_pipeline,
  type query_variant_ladder,
} from '../../../kernel';

export const current_query_ladder = (query_text: string): query_variant_ladder => [{ variant_label: QUERY_VARIANT_LABEL_CURRENT, query_text, degrades_run: false }];

/** One anonymous question; undefined when AniList does not answer with data. */
export async function ask_anilist(
  pipeline: anilist_request_pipeline,
  request_kind: string,
  variant_ladder: query_variant_ladder,
  query_variables: Readonly<Record<string, unknown>>,
): Promise<unknown> {
  const outcome = await pipeline.send_request(build_anonymous_request(request_kind, variant_ladder, query_variables));
  return outcome.outcome_kind === RESPONSE_CLASS_DATA ? outcome.answered_data : undefined;
}
