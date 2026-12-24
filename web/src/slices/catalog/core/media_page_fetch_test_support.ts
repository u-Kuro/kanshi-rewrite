import * as valibot from 'valibot';
import { create_anilist_rate_limiter, create_anilist_request_pipeline, plain_object_schema } from '../../../kernel';
import type {
  anilist_rate_limiter_options,
  anilist_request_pipeline,
  anilist_transport,
  transport_request,
  transport_response,
} from '../../../kernel';
import { ANILIST_ID_FIELD, RAW_MEDIA_FIELD } from './media_object_adapter_constants';
import { RAW_PAGE_FIELD } from './media_page_adapter_constants';
import { raw_data_with_page } from './media_page_fixtures_test_support';

const sent_request_body_schema = valibot.object({
  query: valibot.string(),
  variables: plain_object_schema,
});

export interface recording_transport {
  readonly transport: anilist_transport;
  readonly sent_requests: readonly transport_request[];
}

export type answer_chooser = (sent_count: number) => transport_response;

/** Answers request number n (counted from one) with whatever choose_answer returns and remembers every request it got. */
export function create_recording_transport(choose_answer: answer_chooser): recording_transport {
  const sent_requests: transport_request[] = [];
  const transport: anilist_transport = (sent_request) => {
    sent_requests.push(sent_request);
    return Promise.resolve(choose_answer(sent_requests.length));
  };
  return { transport, sent_requests };
}

/** A clock that only moves when the code sleeps and a sleep that returns at once, so no test waits. */
export function create_instant_time(): anilist_rate_limiter_options {
  const slept_durations: number[] = [];
  return {
    read_clock_milliseconds: () => slept_durations.reduce((total_milliseconds, duration_milliseconds) => total_milliseconds + duration_milliseconds, 0),
    sleep_milliseconds: (duration_milliseconds) => {
      slept_durations.push(duration_milliseconds);
      return Promise.resolve();
    },
  };
}

export function create_pipeline_over(transport: anilist_transport): anilist_request_pipeline {
  const instant_time = create_instant_time();
  return create_anilist_request_pipeline({
    limiter: create_anilist_rate_limiter(instant_time),
    transport,
    sleep_milliseconds: instant_time.sleep_milliseconds,
  });
}

export function create_json_answer(status: number, body: unknown): transport_response {
  return { status, headers: new Headers(), body_text: JSON.stringify(body) };
}

export function read_sent_body(sent_request: transport_request): valibot.InferOutput<typeof sent_request_body_schema> {
  const parsed_body: unknown = JSON.parse(sent_request.body_text);
  return valibot.parse(sent_request_body_schema, parsed_body);
}

const STATUS_OK = 200;
const STATUS_SERVICE_UNAVAILABLE = 503;
const ANSWER_DATA_MEMBER = 'data';
const UNAVAILABLE_MESSAGE = 'The service is down for the page fetch test.';

export function data_answer(raw_data: unknown, partial_error_messages: readonly string[] = []): transport_response {
  const error_members = partial_error_messages.length === 0 ? {} : { errors: partial_error_messages.map((message) => ({ message })) };
  return create_json_answer(STATUS_OK, { [ANSWER_DATA_MEMBER]: raw_data, ...error_members });
}

export function error_answer(status: number, message: string): transport_response {
  return create_json_answer(status, { errors: [{ message }] });
}

function first_media_answer(first_media: Record<string, number>): transport_response {
  return data_answer(raw_data_with_page({ [RAW_PAGE_FIELD.media]: [first_media] }));
}

export const highest_id_answer = (highest_media_id: number): transport_response => first_media_answer({ [ANILIST_ID_FIELD]: highest_media_id });

export const latest_change_answer = (latest_change_time: number): transport_response =>
  first_media_answer({ [RAW_MEDIA_FIELD.updated_at]: latest_change_time });

export function answers_in_order(page_answers: readonly transport_response[]): answer_chooser {
  return (sent_count) => page_answers[sent_count - 1] ?? error_answer(STATUS_SERVICE_UNAVAILABLE, UNAVAILABLE_MESSAGE);
}
