import { readdirSync } from 'node:fs';
import path from 'node:path';
import { REPOSITORY_ROOT, is_main_module } from './tool_paths.mjs';

const SKIPPED_DIRECTORY_NAMES = new Set(['node_modules', 'dist', 'dist-builder', 'target', '.git', 'build', '.gradle', '.kotlin']);
const SAMPLES_RELATIVE_PATH = 'tools/lint/samples';
const BAD_SAMPLE_DIRECTORY_NAME = 'bad';
/** Names a tool looks for exactly as written; each one needs its reason here. */
const TOOL_FIXED_NAMES = new Set(['pnpm-lock.yaml', 'pnpm-workspace.yaml', 'README.md', 'LICENSE', 'Cargo.toml', 'Cargo.lock', 'rust-toolchain.toml', 'AndroidManifest.xml', 'gradle-wrapper.jar', 'gradle-wrapper.properties']);
const SNAKE_WORD_PATTERN = '[a-z0-9]+(_[a-z0-9]+)*';
const PLAIN_NAME_PATTERN = new RegExp(`^\\.?${SNAKE_WORD_PATTERN}(\\.${SNAKE_WORD_PATTERN})*$`);
const SCSS_PARTIAL_PATTERN = new RegExp(`^_${SNAKE_WORD_PATTERN}\\.scss$`);

export function is_allowed_name(entry_name) {
  return TOOL_FIXED_NAMES.has(entry_name) || PLAIN_NAME_PATTERN.test(entry_name) || SCSS_PARTIAL_PATTERN.test(entry_name);
}

function is_skipped_directory(entry, relative_path) {
  const is_bad_sample = relative_path.startsWith(SAMPLES_RELATIVE_PATH) && entry.name === BAD_SAMPLE_DIRECTORY_NAME;
  return entry.isDirectory() && (SKIPPED_DIRECTORY_NAMES.has(entry.name) || is_bad_sample);
}

export function find_bad_file_names(root_directory) {
  const violations = [];
  for (const entry of readdirSync(root_directory, { withFileTypes: true })) {
    const entry_path = path.join(root_directory, entry.name);
    const relative_path = path.relative(REPOSITORY_ROOT, entry_path).split(path.sep).join('/');
    if (is_skipped_directory(entry, relative_path)) {
      continue;
    }
    if (!is_allowed_name(entry.name)) {
      violations.push(`${relative_path} is not snake_case: rename it, or use kebab-case only where snake_case is impossible and add the reason to TOOL_FIXED_NAMES`);
    }
    if (entry.isDirectory()) {
      violations.push(...find_bad_file_names(entry_path));
    }
  }
  return violations;
}

if (is_main_module(import.meta.url)) {
  const roots = process.argv.length > 2 ? process.argv.slice(2) : [REPOSITORY_ROOT];
  const violations = roots.flatMap((root) => find_bad_file_names(path.resolve(REPOSITORY_ROOT, root)));
  console.log(violations.join('\n'));
  process.exitCode = violations.length > 0 ? 1 : 0;
}
