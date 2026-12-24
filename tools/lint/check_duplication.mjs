import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { REPOSITORY_ROOT, collect_files, find_binary_path, is_main_module } from './tool_paths.mjs';

const DEFAULT_DIRECTORIES = ['web/src'];
const MINIMUM_DUPLICATE_TOKENS = 15;
const MINIMUM_DUPLICATE_LINES = 0;
const MAXIMUM_DUPLICATION_PERCENT = 0;
const CHECKED_FORMATS = 'typescript,scss';
// Import statements repeat by nature and cannot be shared. jscpd splits this option on commas, so keep commas out.
const IMPORT_STATEMENT_PATTERN = '(?m)^import\\b[^;]*;';
const CHECKED_FILE_SUFFIXES = ['.ts', '.scss'];
const IGNORE_START_MARKER = 'jscpd:ignore-start';
const IGNORE_END_MARKER = 'jscpd:ignore-end';
const IGNORE_REASON_PREFIX = ' - different meaning: ';
const MINIMUM_IGNORE_REASON_WORDS = 3;
const COMMENT_CLOSER_PATTERN = /\*\/\s*$/;
const WORD_SEPARATOR_PATTERN = /\s+/;

function find_clones(directories) {
  const outcome = spawnSync(process.execPath, [
    find_binary_path('jscpd', 'jscpd'),
    '--min-tokens', String(MINIMUM_DUPLICATE_TOKENS),
    '--min-lines', String(MINIMUM_DUPLICATE_LINES),
    '--threshold', String(MAXIMUM_DUPLICATION_PERCENT),
    '--reporters', 'console',
    '--format', CHECKED_FORMATS,
    '--ignore-pattern', IMPORT_STATEMENT_PATTERN,
    '--no-colors', '--no-tips',
    ...directories,
  ], { cwd: REPOSITORY_ROOT, encoding: 'utf8' });
  const report = `${outcome.stdout}${outcome.stderr}`.trim();
  return outcome.status === 0 ? [] : [report || `jscpd exited with status ${String(outcome.status)}`];
}

function has_checked_suffix(file_name) {
  return CHECKED_FILE_SUFFIXES.some((suffix) => file_name.endsWith(suffix));
}

function read_ignore_reason_problem(text_after_start_marker) {
  if (!text_after_start_marker.startsWith(IGNORE_REASON_PREFIX)) {
    return `must continue with "${IGNORE_REASON_PREFIX.trim()}" and a reason`;
  }
  const reason_words = text_after_start_marker.slice(IGNORE_REASON_PREFIX.length).replace(COMMENT_CLOSER_PATTERN, '').trim().split(WORD_SEPARATOR_PATTERN).filter((word) => word.length > 0);
  return reason_words.length >= MINIMUM_IGNORE_REASON_WORDS ? undefined : `needs a reason of at least ${String(MINIMUM_IGNORE_REASON_WORDS)} words saying how the two uses differ in meaning`;
}

function read_marker_problems(file_path) {
  const problems = [];
  const relative_path = path.relative(REPOSITORY_ROOT, file_path);
  let open_marker_line_number;
  readFileSync(file_path, 'utf8').split('\n').forEach((line_text, line_index) => {
    const line_number = line_index + 1;
    const start_index = line_text.indexOf(IGNORE_START_MARKER);
    if (start_index >= 0) {
      const reason_problem = read_ignore_reason_problem(line_text.slice(start_index + IGNORE_START_MARKER.length));
      if (reason_problem !== undefined) {
        problems.push(`${relative_path}:${String(line_number)}: ${IGNORE_START_MARKER} ${reason_problem}`);
      }
      if (open_marker_line_number !== undefined) {
        problems.push(`${relative_path}:${String(line_number)}: ${IGNORE_START_MARKER} inside the block opened at line ${String(open_marker_line_number)}`);
      }
      open_marker_line_number = line_number;
    } else if (line_text.includes(IGNORE_END_MARKER)) {
      if (open_marker_line_number === undefined) {
        problems.push(`${relative_path}:${String(line_number)}: ${IGNORE_END_MARKER} without a ${IGNORE_START_MARKER}`);
      }
      open_marker_line_number = undefined;
    }
  });
  if (open_marker_line_number !== undefined) {
    problems.push(`${relative_path}:${String(open_marker_line_number)}: ${IGNORE_START_MARKER} is never closed by ${IGNORE_END_MARKER}`);
  }
  return problems;
}

export function find_ignore_marker_problems(directories) {
  return directories
    .flatMap((directory) => collect_files(path.resolve(REPOSITORY_ROOT, directory), has_checked_suffix))
    .flatMap(read_marker_problems);
}

export function find_duplication(directories) {
  return [...find_clones(directories), ...find_ignore_marker_problems(directories)];
}

if (is_main_module(import.meta.url)) {
  const findings = find_duplication(process.argv.length > 2 ? process.argv.slice(2) : DEFAULT_DIRECTORIES);
  console.log(findings.join('\n'));
  process.exitCode = findings.length > 0 ? 1 : 0;
}
