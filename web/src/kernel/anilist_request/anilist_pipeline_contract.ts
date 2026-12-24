import type {
  OUTCOME_ALL_VARIANTS_REJECTED,
  OUTCOME_OUTAGE_RETRIES_EXHAUSTED,
  OUTCOME_RATE_LIMIT_RETRIES_EXHAUSTED,
  query_variant_label,
} from './anilist_pipeline_constants';
import type { rate_limited_response } from './anilist_rate_limiter';
import type {
  RESPONSE_CLASS_AUTHENTICATION_FAILED,
  RESPONSE_CLASS_DATA,
  RESPONSE_CLASS_IP_BLOCKED,
  RESPONSE_CLASS_UNEXPECTED,
} from './anilist_request_constants';

/** One query text of a request kind (architecture.md 17.2). */
export interface query_variant {
  readonly variant_label: query_variant_label;
  readonly query_text: string;
  /** True when this text asks for fewer fields: a run that used it overwrites only the essential fields and shows one notice. */
  readonly degrades_run: boolean;
}

/** At least one variant, tried in order. Only a refused query text moves on to the next one. */
export type query_variant_ladder = readonly [query_variant, ...query_variant[]];

export interface cancellable_request {
  /** Cancels the request: every wait ends and nothing more is sent. */
  readonly signal?: AbortSignal | undefined;
}

export interface pipeline_request extends cancellable_request {
  /** Names the request kind, so the winning variant is remembered per kind for the rest of the run. */
  readonly request_kind: string;
  readonly variant_ladder: query_variant_ladder;
  readonly query_variables: Readonly<Record<string, unknown>>;
  readonly access_token: string | null;
  readonly manifest_endpoint_url: string | null;
}

export interface transport_request extends cancellable_request {
  readonly url: string;
  readonly body_text: string;
  readonly access_token: string | null;
}

export interface transport_response extends rate_limited_response {
  readonly body_text: string;
}

/** A fetch-like function. It throws when no answer arrived at all (network failure); the pipeline treats that as an outage. */
export type anilist_transport = (request: transport_request) => Promise<transport_response>;

export interface answered_outcome {
  readonly outcome_kind: typeof RESPONSE_CLASS_DATA;
  /** The raw GraphQL data member; the slice adapter is the next reader (architecture.md 17.1). */
  readonly answered_data: unknown;
  /** Messages of a partial answer; the caller logs them with tokens redacted (T7). */
  readonly error_messages: readonly string[];
  readonly variant_label: query_variant_label;
  readonly degraded: boolean;
  readonly attempt_count: number;
}

export type failed_outcome_kind =
  | typeof RESPONSE_CLASS_AUTHENTICATION_FAILED
  | typeof RESPONSE_CLASS_IP_BLOCKED
  | typeof RESPONSE_CLASS_UNEXPECTED
  | typeof OUTCOME_ALL_VARIANTS_REJECTED
  | typeof OUTCOME_OUTAGE_RETRIES_EXHAUSTED
  | typeof OUTCOME_RATE_LIMIT_RETRIES_EXHAUSTED;

export interface failed_outcome {
  readonly outcome_kind: failed_outcome_kind;
  readonly error_messages: readonly string[];
  readonly attempt_count: number;
}

export type pipeline_outcome = answered_outcome | failed_outcome;
