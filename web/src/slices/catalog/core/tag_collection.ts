import * as valibot from 'valibot';
import { RESPONSE_CLASS_DATA, build_anonymous_request, read_query_document, safe_integer_at_least, send_logged_request } from '../../../kernel';
import type { anilist_question_options } from '../../../kernel';
import tag_collection_document_text from '../../../../../contracts/anilist/tag_collection.graphql?raw';
import { CURRENT_NAMES_ONLY_VARIANT_LABELS } from './media_page_query_constants';
import {
  TAG_ANSWER_FIELD,
  TAG_COLLECTION_AGE_MILLISECONDS,
  TAG_COLLECTION_FORMAT_VERSION,
  TAG_COLLECTION_REQUEST_KIND,
  UNKNOWN_TAG_RETRY_MILLISECONDS,
} from './tag_collection_constants';

export const TAG_COLLECTION_QUERY = read_query_document(tag_collection_document_text, CURRENT_NAMES_ONLY_VARIANT_LABELS);

/** The stored copy of every tag description, replaced as a whole. */
export const tag_collection_schema = valibot.strictObject({
  format_version: valibot.literal(TAG_COLLECTION_FORMAT_VERSION),
  fetched_at: safe_integer_at_least(0),
  descriptions: valibot.record(valibot.string(), valibot.string()),
});

export type tag_collection = valibot.InferOutput<typeof tag_collection_schema>;

const tag_answer_schema = valibot.object({
  [TAG_ANSWER_FIELD]: valibot.pipe(
    valibot.array(valibot.object({ name: valibot.string(), description: valibot.nullable(valibot.string()) })),
    valibot.minLength(1),
  ),
});

export function is_tag_collection_due(stored: tag_collection | undefined, shown_tag_names: readonly string[], now_milliseconds: number): boolean {
  if (stored === undefined) {
    return true;
  }
  const age_milliseconds = now_milliseconds - stored.fetched_at;
  if (age_milliseconds >= TAG_COLLECTION_AGE_MILLISECONDS) {
    return true;
  }
  return age_milliseconds >= UNKNOWN_TAG_RETRY_MILLISECONDS && shown_tag_names.some((tag_name) => !Object.hasOwn(stored.descriptions, tag_name));
}

/** Undefined when AniList gave no usable list, so the caller keeps the copy it has. */
export async function request_tag_collection(options: anilist_question_options, fetched_at: number): Promise<tag_collection | undefined> {
  const request = build_anonymous_request(TAG_COLLECTION_REQUEST_KIND, TAG_COLLECTION_QUERY.variant_ladder, {});
  const outcome = await send_logged_request(options, request);
  if (outcome.outcome_kind !== RESPONSE_CLASS_DATA) {
    return undefined;
  }
  const answer = valibot.safeParse(tag_answer_schema, outcome.answered_data);
  if (!answer.success) {
    return undefined;
  }
  const descriptions = Object.fromEntries(answer.output[TAG_ANSWER_FIELD].map((tag) => [tag.name, tag.description ?? '']));
  return { format_version: TAG_COLLECTION_FORMAT_VERSION, fetched_at, descriptions };
}
