import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPOSITORY_ROOT, find_binary_path } from './tool_paths.mjs';

const tools_directory = path.dirname(fileURLToPath(import.meta.url));
const check_script = (script_name) => path.join(tools_directory, script_name);

const steps = [
  ['eslint', [find_binary_path('eslint', 'eslint'), '--max-warnings', '0', '.']],
  ['stylelint', [find_binary_path('stylelint', 'stylelint'), '--max-warnings', '0', '--allow-empty-input', '**/*.scss']],
  ['file-names', [check_script('check_file_names.mjs')]],
  ['check-pins', [check_script('check_pins.mjs')]],
  ['slice-graph', [check_script('check_slice_graph.mjs')]],
  ['source-rules', [check_script('check_source_rules.mjs')]],
  ['duplication', [check_script('check_duplication.mjs')]],
];

let exit_code = 0;
for (const [step_name, step_arguments] of steps) {
  const outcome = spawnSync(process.execPath, step_arguments, { cwd: REPOSITORY_ROOT, stdio: 'inherit' });
  console.log(`${step_name}: ${outcome.status === 0 ? 'OK' : 'FAILED'}`);
  exit_code ||= outcome.status ?? 1;
}
process.exitCode = exit_code;
