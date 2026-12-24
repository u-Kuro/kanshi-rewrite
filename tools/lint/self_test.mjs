import { rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ESLint } from 'eslint';
import stylelint from 'stylelint';
import { find_bad_file_names } from './check_file_names.mjs';
import { find_duplication } from './check_duplication.mjs';
import { find_action_pin_violations, find_cargo_pin_violations, find_gradle_pin_violations, find_pin_violations } from './check_pins.mjs';
import { find_slice_graph_violations } from './check_slice_graph.mjs';
import { collect_type_script_files, find_export_collisions, find_repeated_literals } from './check_source_rules.mjs';
import { create_eslint_config } from './eslint_rules.mjs';
import { create_stylelint_config } from './stylelint_rules.mjs';
import { REPOSITORY_ROOT } from './tool_paths.mjs';

const SAMPLES = 'tools/lint/samples';
const GENERATED_LONG_FILE = `${SAMPLES}/bad/eslint/too_long.ts`;
const GENERATED_LINE_COUNT = 310;
const NAME_COLUMN_WIDTH = 34;
const VERDICT_COLUMN_WIDTH = 46;
const MAXIMUM_FALSE_ALARM_PREVIEW = 110;

const from_root = (relative_path) => path.resolve(REPOSITORY_ROOT, relative_path);
const to_relative = (absolute_path) => path.relative(REPOSITORY_ROOT, absolute_path).split(path.sep).join('/');
const type_script_in = (directory) => collect_type_script_files(from_root(directory));

async function lint_type_script(patterns, lint_bad_samples) {
  const linter = new ESLint({ cwd: REPOSITORY_ROOT, overrideConfigFile: true, overrideConfig: create_eslint_config(REPOSITORY_ROOT, { lint_bad_samples }) });
  const results = await linter.lintFiles(patterns);
  return results.flatMap((result) => result.messages.map((message) => ({ file: to_relative(result.filePath), text: `${message.ruleId ?? 'parse-error'}: ${message.message}` })));
}

async function lint_styles(patterns, lint_bad_samples) {
  const outcome = await stylelint.lint({ config: create_stylelint_config({ lint_bad_samples }), files: patterns, cwd: REPOSITORY_ROOT, allowEmptyInput: true });
  return outcome.results.flatMap((result) => [
    ...result.invalidOptionWarnings.map((warning) => ({ file: to_relative(result.source ?? ''), text: `invalid option: ${warning.text}` })),
    ...result.warnings.map((warning) => ({ file: to_relative(result.source ?? ''), text: `${warning.rule}: ${warning.text}` })),
  ]);
}

function write_too_long_sample() {
  const lines = Array.from({ length: GENERATED_LINE_COUNT }, (_unused, index) => `export const SAMPLE_LINE_${String(index).padStart(3, '0')} = 'x';`);
  writeFileSync(from_root(GENERATED_LONG_FILE), `${lines.join('\n')}\n`);
}

function judge({ name, bad_findings, expected_fragments, clean_findings }) {
  const bad_text = bad_findings.join('\n');
  const missing = expected_fragments.filter((fragment) => !bad_text.includes(fragment));
  const caught = bad_findings.length > 0 && missing.length === 0;
  const bad_verdict = caught ? `fails as expected (${bad_findings.length} findings)` : `NOT CAUGHT, missing: ${missing.join(', ') || 'any finding'}`;
  const clean_verdict = clean_findings.length === 0 ? 'passes' : `FALSE ALARM: ${clean_findings[0].slice(0, MAXIMUM_FALSE_ALARM_PREVIEW)}`;
  console.log(`${name.padEnd(NAME_COLUMN_WIDTH)}${bad_verdict.padEnd(VERDICT_COLUMN_WIDTH)}${clean_verdict}`);
  return caught && clean_findings.length === 0;
}

const eslint_clean_findings = (await lint_type_script([`${SAMPLES}/clean/**/*.ts`, 'web/src/**/*.ts'], false)).map((finding) => `${finding.file} ${finding.text}`);
write_too_long_sample();
let eslint_bad_findings;
try {
  eslint_bad_findings = await lint_type_script([`${SAMPLES}/bad/eslint/**/*.ts`], true);
} finally {
  rmSync(from_root(GENERATED_LONG_FILE), { force: true });
}
const eslint_row_for = (file_name, expected_fragments) => ({
  name: `eslint ${expected_fragments.join(' + ').replace('@typescript-eslint/', '')}`,
  bad_findings: eslint_bad_findings.filter((finding) => finding.file.endsWith(`/${file_name}`)).map((finding) => finding.text),
  expected_fragments,
  clean_findings: eslint_clean_findings,
});
const style_bad_findings = (await lint_styles([`${SAMPLES}/bad/stylelint/**/*.scss`], true)).map((finding) => finding.text);
const style_clean_findings = (await lint_styles([`${SAMPLES}/clean/**/*.scss`, 'web/**/*.scss'], false)).map((finding) => finding.text);

const gates = [
  { name: 'check-pins', bad_findings: [...find_pin_violations([from_root(`${SAMPLES}/bad/pins/package.json`)]), ...find_action_pin_violations([from_root(`${SAMPLES}/bad/pins/workflow.yml`)]), ...find_cargo_pin_violations([from_root(`${SAMPLES}/bad/pins/Cargo.toml`)]), ...find_gradle_pin_violations([from_root(`${SAMPLES}/bad/pins/libs.versions.toml`)])], expected_fragments: ['tag-sample', 'branch-sample', 'short-commit-sample', 'unversioned-sample', 'caret-sample', 'latest-sample', 'tilde-sample', 'star-sample', 'packageManager', 'devEngines.runtime.version', 'cargo-caret-sample', 'cargo-table-sample', 'cargo-git-sample', 'cargo-split-sample', 'gradle-plus-sample', 'gradle-snapshot-sample', 'gradle-unversioned-sample', 'gradle-string-sample', 'libraries.gradle_table_sample'], clean_findings: [...find_pin_violations([from_root(`${SAMPLES}/clean/pins/package.json`)]), ...find_action_pin_violations([from_root(`${SAMPLES}/clean/pins/workflow.yml`)]), ...find_cargo_pin_violations([from_root(`${SAMPLES}/clean/pins/Cargo.toml`)]), ...find_gradle_pin_violations([from_root(`${SAMPLES}/clean/pins/libs.versions.toml`)])] },
  { name: 'slice graph (dependency-cruiser)', bad_findings: await find_slice_graph_violations(`${SAMPLES}/bad/slice_graph/src`), expected_fragments: ['kernel-imports-no-slice', 'no-circular', 'logic-imports-neither-ui-nor-storage', 'slice-user_list-imports-only-listed-slices', 'import-only-through-slice-entry', 'outside-code-imports-only-slice-entry', 'catalog-core-stays-pure', 'slice-imports-no-app'], clean_findings: await find_slice_graph_violations(`${SAMPLES}/clean/slice_graph/src`) },
  { name: 'repeated literals (policy 5)', bad_findings: find_repeated_literals(type_script_in(`${SAMPLES}/bad/literals`)), expected_fragments: ['repeated-literal-sample', '4242'], clean_findings: find_repeated_literals(type_script_in(`${SAMPLES}/clean`)) },
  { name: 'export collisions (policy 10)', bad_findings: find_export_collisions(type_script_in(`${SAMPLES}/bad/collisions`)), expected_fragments: ['build_label'], clean_findings: find_export_collisions(type_script_in(`${SAMPLES}/clean`)) },
  { name: 'duplicate lines (jscpd, policy 6)', bad_findings: find_duplication([`${SAMPLES}/bad/duplication`]), expected_fragments: ['first_copy.ts', 'duplicate_line.scss', 'bad_marker.ts', 'one_line_first.ts'], clean_findings: find_duplication([`${SAMPLES}/clean`]) },
  eslint_row_for('magic_number.ts', ['@typescript-eslint/no-magic-numbers']),
  eslint_row_for('naming.ts', ['@typescript-eslint/naming-convention', 'id-length']),
  eslint_row_for('camel_names.ts', ['@typescript-eslint/naming-convention', 'snake_case']),
  eslint_row_for('vague_name.ts', ['id-denylist']),
  eslint_row_for('too_complex.ts', ['complexity']),
  eslint_row_for('too_long.ts', ['max-lines']),
  { name: 'stylelint rules', bad_findings: style_bad_findings, expected_fragments: ['scss/dollar-variable-pattern', 'scss/at-mixin-pattern', 'selector-class-pattern', 'declaration-property-value-disallowed-list', 'no-duplicate-selectors'], clean_findings: style_clean_findings },
  { name: 'file/folder names', bad_findings: find_bad_file_names(from_root(`${SAMPLES}/bad/file_names`)), expected_fragments: ['CamelCase.txt', 'kebab-case.txt', 'snake_Mixed.txt', '_leading.txt', 'Bad-Folder'], clean_findings: find_bad_file_names(from_root(`${SAMPLES}/clean/file_names`)) },
];

console.log(`${'GATE'.padEnd(NAME_COLUMN_WIDTH)}${'BAD SAMPLE'.padEnd(VERDICT_COLUMN_WIDTH)}CLEAN SAMPLE`);
const verdicts = gates.map((gate) => judge(gate));
console.log(verdicts.every(Boolean) ? 'SELF-TEST OK: every gate fails on its bad sample and passes on the clean one' : 'SELF-TEST FAILED');
process.exitCode = verdicts.every(Boolean) ? 0 : 1;
