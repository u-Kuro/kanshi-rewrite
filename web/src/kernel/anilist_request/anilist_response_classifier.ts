import * as valibot from 'valibot';
import {
  AUTHENTICATION_MESSAGE_FRAGMENTS,
  ERROR_MESSAGE_SEPARATOR,
  GRAPHQL_DATA_MEMBER,
  HTTP_STATUS_BAD_REQUEST,
  HTTP_STATUS_FIRST_SERVER_ERROR,
  HTTP_STATUS_FORBIDDEN,
  HTTP_STATUS_LAST_SERVER_ERROR,
  HTTP_STATUS_OK,
  HTTP_STATUS_TOO_MANY_REQUESTS,
  HTTP_STATUS_UNAUTHORIZED,
  IP_BLOCK_REQUIRED_FRAGMENTS,
  RESPONSE_CLASS_AUTHENTICATION_FAILED,
  RESPONSE_CLASS_DATA,
  RESPONSE_CLASS_IP_BLOCKED,
  RESPONSE_CLASS_OUTAGE,
  RESPONSE_CLASS_RATE_LIMITED,
  RESPONSE_CLASS_UNEXPECTED,
  RESPONSE_CLASS_VARIANT_REJECTED,
  VARIANT_REJECTION_MESSAGE_FRAGMENTS,
} from './anilist_request_constants';
import type { response_class } from './anilist_request_constants';

/** Tolerant on purpose: AniList answers are read at the border, unknown keys are stripped (architecture.md 17.1). */
const graphql_envelope_schema = valibot.object({
  [GRAPHQL_DATA_MEMBER]: valibot.optional(valibot.unknown()),
  errors: valibot.optional(valibot.array(valibot.object({ message: valibot.optional(valibot.string()) }))),
});

type graphql_envelope = valibot.InferOutput<typeof graphql_envelope_schema>;

export interface response_to_classify {
  readonly status: number;
  readonly body_text: string;
}

export interface classified_response {
  readonly response_class: response_class;
  /** The raw GraphQL data member, only for the data class; the slice adapter is the next reader. */
  readonly answered_data: unknown;
  readonly error_messages: readonly string[];
}

/** What the rules may read about an answer. */
interface answer_evidence {
  readonly status: number;
  /** The messages of a JSON answer joined, or the raw text of anything else. */
  readonly message_text: string;
  readonly error_messages: readonly string[];
}

function build_classification(
  response_class: response_class,
  answered_data: unknown,
  error_messages: readonly string[],
): classified_response {
  return { response_class, answered_data, error_messages };
}

function parse_envelope(body_text: string): graphql_envelope | null {
  let parsed_json: unknown;
  try {
    parsed_json = JSON.parse(body_text);
  } catch {
    return null;
  }
  const envelope_result = valibot.safeParse(graphql_envelope_schema, parsed_json);
  return envelope_result.success ? envelope_result.output : null;
}

function collect_error_messages(envelope: graphql_envelope | null): readonly string[] {
  const reported_errors = envelope?.errors ?? [];
  return reported_errors.flatMap((reported_error) => (reported_error.message === undefined ? [] : [reported_error.message]));
}

function count_fragments_in(text: string, fragments: readonly string[]): number {
  const lower_case_text = text.toLowerCase();
  return fragments.filter((fragment) => lower_case_text.includes(fragment)).length;
}

function mentions_any_fragment(text: string, fragments: readonly string[]): boolean {
  return count_fragments_in(text, fragments) > 0;
}

function mentions_every_fragment(required_fragments: readonly string[], text: string): boolean {
  return count_fragments_in(text, required_fragments) === required_fragments.length;
}

function is_outage_status(status: number): boolean {
  const is_server_error = status >= HTTP_STATUS_FIRST_SERVER_ERROR && status <= HTTP_STATUS_LAST_SERVER_ERROR;
  return is_server_error || status === HTTP_STATUS_FORBIDDEN;
}

/** The IP block and the token message are read before anything else: AniList sends the token message with status 400. */
function classify_access_failure(evidence: answer_evidence): classified_response | null {
  if (mentions_every_fragment(IP_BLOCK_REQUIRED_FRAGMENTS, evidence.message_text)) {
    return build_classification(RESPONSE_CLASS_IP_BLOCKED, null, evidence.error_messages);
  }
  if (
    evidence.status === HTTP_STATUS_UNAUTHORIZED ||
    mentions_any_fragment(evidence.message_text, AUTHENTICATION_MESSAGE_FRAGMENTS)
  ) {
    return build_classification(RESPONSE_CLASS_AUTHENTICATION_FAILED, null, evidence.error_messages);
  }
  return null;
}

/** An answer that is JSON and not an outage: data, a refused query text, or nothing usable. */
function classify_answer(evidence: answer_evidence, answered_data: unknown): classified_response {
  if (evidence.status === HTTP_STATUS_OK && answered_data !== null) {
    return build_classification(RESPONSE_CLASS_DATA, answered_data, evidence.error_messages);
  }
  if (
    evidence.status === HTTP_STATUS_BAD_REQUEST ||
    mentions_any_fragment(evidence.message_text, VARIANT_REJECTION_MESSAGE_FRAGMENTS)
  ) {
    return build_classification(RESPONSE_CLASS_VARIANT_REJECTED, null, evidence.error_messages);
  }
  return build_classification(RESPONSE_CLASS_UNEXPECTED, null, evidence.error_messages);
}

/** Decides what an answer from AniList means for the caller (architecture.md 17.3). */
export function classify_anilist_response(response: response_to_classify): classified_response {
  if (response.status === HTTP_STATUS_TOO_MANY_REQUESTS) {
    return build_classification(RESPONSE_CLASS_RATE_LIMITED, null, []);
  }
  const envelope = parse_envelope(response.body_text);
  const error_messages = collect_error_messages(envelope);
  const evidence: answer_evidence = {
    status: response.status,
    message_text: envelope === null ? response.body_text : error_messages.join(ERROR_MESSAGE_SEPARATOR),
    error_messages,
  };
  const access_failure = classify_access_failure(evidence);
  if (access_failure !== null) {
    return access_failure;
  }
  if (envelope === null || is_outage_status(response.status)) {
    return build_classification(RESPONSE_CLASS_OUTAGE, null, error_messages);
  }
  return classify_answer(evidence, envelope[GRAPHQL_DATA_MEMBER] ?? null);
}
