import process from 'node:process';
import { parseArgs } from 'node:util';
import { create_global_fetch_anilist_pipeline, create_timer_time_source, LINE_FEED } from '../../../kernel';
import { CONTRACTS_DIRECTORY, RECORD_LINE_PREFIX, USER_NAME_OPTION, USER_NAME_OPTION_TYPE } from './drift_cli_constants';
import { record_fixture_files } from './fixture_files';

const { values } = parseArgs({ options: { [USER_NAME_OPTION]: { type: USER_NAME_OPTION_TYPE } } });
const summary = await record_fixture_files({
  contracts_directory: CONTRACTS_DIRECTORY,
  pipeline: create_global_fetch_anilist_pipeline(create_timer_time_source(setTimeout)),
  user_name: values[USER_NAME_OPTION],
});
const prefixed = (prefix: string, names: readonly string[]) => names.map((name) => `${prefix} ${name}`);
console.log(
  [
    ...prefixed(RECORD_LINE_PREFIX.written, summary.written_files),
    ...prefixed(RECORD_LINE_PREFIX.skipped, summary.skipped_cases),
    ...prefixed(RECORD_LINE_PREFIX.failed, summary.failed_cases),
  ].join(LINE_FEED),
);
if (summary.failed_cases.length > 0) {
  process.exitCode = 1;
}
