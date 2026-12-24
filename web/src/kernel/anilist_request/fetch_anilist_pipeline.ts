import { create_fetch_anilist_transport } from './anilist_fetch_transport';
import { create_anilist_rate_limiter, type anilist_rate_limiter_options } from './anilist_rate_limiter';
import { create_anilist_request_pipeline, type anilist_request_pipeline } from './anilist_request_pipeline';

/** The clock of this device with a sleep over the given timer (a page and Node have their own). */
export function create_timer_time_source(schedule_timeout: (finish: () => void, duration_milliseconds: number) => void): anilist_rate_limiter_options {
  return {
    read_clock_milliseconds: () => Date.now(),
    sleep_milliseconds: (duration_milliseconds) =>
      new Promise<void>((resolve) => {
        schedule_timeout(resolve, duration_milliseconds);
      }),
  };
}

/** A pipeline with its own limiter that sends through the given fetch. */
export function create_fetch_anilist_pipeline(
  request_time: anilist_rate_limiter_options,
  send_fetch: Parameters<typeof create_fetch_anilist_transport>[0],
): anilist_request_pipeline {
  return create_anilist_request_pipeline({
    limiter: create_anilist_rate_limiter(request_time),
    transport: create_fetch_anilist_transport(send_fetch),
    sleep_milliseconds: request_time.sleep_milliseconds,
  });
}

/** A pipeline that sends through the runtime's own fetch. */
export function create_global_fetch_anilist_pipeline(request_time: anilist_rate_limiter_options): anilist_request_pipeline {
  return create_fetch_anilist_pipeline(request_time, (request_url, request_options) => fetch(request_url, request_options));
}
