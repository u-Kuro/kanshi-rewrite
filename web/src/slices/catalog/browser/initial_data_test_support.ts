import { INITIAL_DATA_RECORD_KINDS } from '../core/initial_data_constants';
import { VALID_MEDIA_ENTRY_RECORD } from '../core/media_entry_fixtures_test_support';
// Helpers shared by the initial data import and mirror tests. Nothing outside the tests imports this file.
import { CONTAINER_KIND_INITIAL_DATA, create_gzip_byte_stream, create_progress_tracker } from '../../../kernel';
import type { stage_progress } from '../../../kernel';

export interface initial_data_file_parts {
  readonly kind?: string;
  readonly record_counts: Record<string, number>;
  readonly record_lines: readonly unknown[];
}

export function build_initial_data_stream({ kind = CONTAINER_KIND_INITIAL_DATA, record_counts, record_lines }: initial_data_file_parts) {
  const manifest = { kind, format_version: 1, release_label: '2026.12.18.11.22', written_by_release_number: 202612181122, record_counts };
  return create_gzip_byte_stream([manifest, ...record_lines].map((line) => JSON.stringify(line)));
}

/** A progress sink on a still clock; every published message is kept. */
export function build_test_progress(published_messages: string[] = []): stage_progress {
  const tracker = create_progress_tracker({ read_clock_milliseconds: () => 0 });
  const publish_progress = (): void => {
    published_messages.push(tracker.create_report('import').message);
  };
  return { tracker, publish_progress };
}

export const NOT_FOUND_STATUS = 404;

/** A file of one entry, the smallest catalog a mirror can serve. */
export const ONE_ENTRY_FILE = { record_counts: { media_entry: 1 }, record_lines: [{ record_kind: INITIAL_DATA_RECORD_KINDS.media_entry, record: VALID_MEDIA_ENTRY_RECORD }] };
