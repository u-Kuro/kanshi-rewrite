import { format_progress_text } from './progress_formatter';
import { create_progress_tracker, type progress_tracker } from './progress_tracker';

/** What a long step uses to show its estimated time: record on the tracker, then publish. */
export interface stage_progress {
  readonly tracker: progress_tracker;
  readonly publish_progress: () => void;
}

export interface stage_progress_options {
  readonly status_message: string;
  readonly read_clock_milliseconds: () => number;
  readonly show_status_text: (status_text: string) => void;
}

/** A fresh tracker per step, so an estimate never carries over. The first status text is shown at once. */
export function start_stage_progress(options: stage_progress_options): stage_progress {
  const tracker = create_progress_tracker({ read_clock_milliseconds: options.read_clock_milliseconds });
  function publish_progress(): void {
    options.show_status_text(format_progress_text(tracker.create_report(options.status_message)));
  }
  publish_progress();
  return { tracker, publish_progress };
}
