// The headless catalog builder: pnpm catalog:build --output <directory> [--last-media-id <id>]
import * as valibot from 'valibot';
import release_record_text from '../../../../../contracts/version/release.json?raw';
import { format_release_label } from '../../../../../tools/release/release_record.mjs';
import { create_timer_time_source, LINE_FEED, read_release_record, release_label_schema, create_global_fetch_anilist_pipeline, resolve_label, start_stage_progress } from '../../../kernel';
import { BOOTSTRAP_STATUS_LABELS } from '../core/catalog_bootstrap_constants';
import { window_progress_reporter } from '../core/catalog_reading';
import { media_id_schema } from '../core/catalog_record';
import { LAST_MEDIA_ID_OPTION, OUTPUT_DIRECTORY_OPTION, PREVIOUS_FILE_OPTION, USAGE_MESSAGE } from './catalog_build_constants';
import { build_catalog_file } from './catalog_build_file';
import { parse_cli_arguments, path_schema } from './catalog_cli_arguments';

const {
  [OUTPUT_DIRECTORY_OPTION]: output_directory,
  [PREVIOUS_FILE_OPTION]: previous_file_path,
  [LAST_MEDIA_ID_OPTION]: last_media_id,
} = parse_cli_arguments(
  {
    [OUTPUT_DIRECTORY_OPTION]: path_schema,
    [PREVIOUS_FILE_OPTION]: valibot.optional(path_schema),
    [LAST_MEDIA_ID_OPTION]: valibot.optional(valibot.pipe(valibot.string(), valibot.transform(Number), media_id_schema)),
  },
  USAGE_MESSAGE,
);
const request_time = create_timer_time_source(setTimeout);
// The job log shows how far a long run got and how long it still needs, also when the job is cut off.
const progress = start_stage_progress({
  status_message: resolve_label(BOOTSTRAP_STATUS_LABELS.local_build),
  read_clock_milliseconds: request_time.read_clock_milliseconds,
  show_status_text: (status_text) => {
    console.log(status_text);
  },
});
const build_result = await build_catalog_file({
  report_window_read: window_progress_reporter(progress),
  pipeline: create_global_fetch_anilist_pipeline(request_time),
  log_error_messages: (error_messages) => {
    console.warn(error_messages.join(LINE_FEED));
  },
  output_directory,
  release_label: valibot.parse(release_label_schema, format_release_label(new Date())),
  written_by_release_number: read_release_record(release_record_text).release_number,
  ...(previous_file_path === undefined ? {} : { previous_file_path }),
  ...(last_media_id === undefined ? {} : { last_media_id }),
});
console.log(JSON.stringify(build_result));
