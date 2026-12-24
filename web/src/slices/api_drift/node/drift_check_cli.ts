// pnpm drift:check [--write-baseline]: the queries against the live AniList API (architecture.md 17.4).
import { appendFileSync } from 'node:fs';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { create_timer_time_source, LINE_FEED, create_global_fetch_anilist_pipeline } from '../../../kernel';
import { run_api_drift_check } from '../core/drift_check';
import { DRIFT_SEVERITY_FAIL } from '../core/drift_constants';
import { fetch_docs_commit_hash } from './docs_commit_hash_fetch';
import { read_drift_inputs, write_drift_baseline } from './drift_baseline_files';
import {
  CONTRACTS_DIRECTORY,
  ENVIRONMENT_FILE_VARIABLE,
  FULL_BUILD_LINE,
  NO_FINDING_LINE,
  STEP_SUMMARY_VARIABLE,
  TOKEN_VARIABLE,
  WRITE_BASELINE_OPTION,
} from './drift_cli_constants';

/** GitHub Actions names these files in the environment; on a laptop there are none. */
function append_lines(file_path: string | undefined, lines: readonly string[]): void {
  if (file_path !== undefined) {
    appendFileSync(file_path, `${lines.join(LINE_FEED)}${LINE_FEED}`);
  }
}

const { values } = parseArgs({ options: { [WRITE_BASELINE_OPTION]: { type: 'boolean' } } });
const inputs = read_drift_inputs(CONTRACTS_DIRECTORY);
const report = await run_api_drift_check({
  ...inputs,
  pipeline: create_global_fetch_anilist_pipeline(create_timer_time_source(setTimeout)),
  read_docs_commit_hash: () => fetch_docs_commit_hash(fetch, process.env[TOKEN_VARIABLE]),
});
const finding_lines = report.findings.map(({ severity, message }) => `${severity}: ${message}`);
const report_lines = finding_lines.length === 0 ? [NO_FINDING_LINE] : finding_lines;
console.log(report_lines.join(LINE_FEED));
append_lines(process.env[STEP_SUMMARY_VARIABLE], report_lines.map((report_line) => `- ${report_line}`));
if (report.requires_full_build) {
  append_lines(process.env[ENVIRONMENT_FILE_VARIABLE], [FULL_BUILD_LINE]);
}
if (values[WRITE_BASELINE_OPTION]) {
  write_drift_baseline(CONTRACTS_DIRECTORY, inputs.seen, report);
}
if (report.findings.some(({ severity }) => severity === DRIFT_SEVERITY_FAIL)) {
  process.exitCode = 1;
}
