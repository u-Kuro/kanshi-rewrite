import { cruise } from 'dependency-cruiser';
import { REPOSITORY_ROOT, is_main_module } from './tool_paths.mjs';
import { build_forbidden_rules } from './slice_graph.mjs';

const DEFAULT_SOURCE_ROOT = 'web/src';

export async function find_slice_graph_violations(source_root) {
  process.chdir(REPOSITORY_ROOT);
  const cruise_result = await cruise([source_root], {
    doNotFollow: { path: 'node_modules' },
    validate: true,
    ruleSet: { forbidden: build_forbidden_rules(source_root) },
    tsPreCompilationDeps: true,
  });
  return cruise_result.output.summary.violations.map((violation) => `${violation.rule.name}: ${violation.from} -> ${violation.to}`);
}

if (is_main_module(import.meta.url)) {
  const violations = await find_slice_graph_violations(process.argv[2] ?? DEFAULT_SOURCE_ROOT);
  console.log(violations.join('\n'));
  process.exitCode = violations.length > 0 ? 1 : 0;
}
