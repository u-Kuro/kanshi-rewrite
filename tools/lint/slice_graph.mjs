// The may-import table of architecture.md section 2. A slice may always import the kernel.
export const SLICE_IMPORT_TABLE = {
  catalog: [],
  'user_list': [],
  'list_editing': ['user_list'],
  settings: [],
  airing: ['catalog', 'user_list', 'list_editing', 'media_list'],
  trailers: ['catalog'],
  'custom_dislikes': [],
  'algorithm_filter': [],
  categories: [],
  recommendations: ['catalog', 'user_list', 'algorithm_filter'],
  affinities: ['recommendations'],
  'media_list': ['catalog', 'user_list', 'recommendations', 'categories', 'custom_dislikes', 'list_editing', 'affinities', 'trailers'],
  'media-details': ['catalog', 'recommendations', 'categories'],
  backup: ['user_list', 'categories', 'custom_dislikes', 'algorithm_filter', 'settings'],
  'settings_screen': ['settings', 'backup', 'categories'],
  notifications: ['catalog', 'user_list'],
  'update_runner': ['catalog', 'user_list', 'recommendations', 'notifications', 'settings'],
  'app_update': [],
  'api_drift': [],
};

const REGULAR_EXPRESSION_SPECIAL_CHARACTERS = /[.*+?^${}()|[\]\\]/g;
const SEVERITY_ERROR = 'error';
const TEST_FILE_PATTERN = '\\.test\\.tsx?$';

function escape_for_regular_expression(text) {
  return text.replace(REGULAR_EXPRESSION_SPECIAL_CHARACTERS, '\\$&');
}

export function build_forbidden_rules(source_root) {
  const root = escape_for_regular_expression(source_root);
  const slice_names = Object.keys(SLICE_IMPORT_TABLE);
  const rules = [
    { name: 'no-circular', severity: SEVERITY_ERROR, from: {}, to: { circular: true } },
    { name: 'kernel-imports-no-slice', severity: SEVERITY_ERROR, from: { path: `^${root}/kernel/` }, to: { path: `^${root}/slices/` } },
    { name: 'slice-imports-no-app', severity: SEVERITY_ERROR, from: { path: `^${root}/slices/` }, to: { path: `^${root}/app/` } },
    { name: 'import-only-through-slice-entry', severity: SEVERITY_ERROR, from: { path: `^${root}/slices/([^/]+)/`, pathNot: TEST_FILE_PATTERN }, to: { path: `^${root}/slices/([^/]+)/(?!(?:ui/)?index\\.ts$)`, pathNot: `^${root}/slices/$1/` } },
    // A test may also take another slice's shared test fixtures, never its other inner files.
    { name: 'test-imports-only-slice-entry-or-test-support', severity: SEVERITY_ERROR, from: { path: `^${root}/slices/([^/]+)/.*\\.test\\.tsx?$` }, to: { path: `^${root}/slices/([^/]+)/(?!(?:ui/)?index\\.ts$)`, pathNot: `^${root}/slices/$1/|_test_support\\.tsx?$` } },
    { name: 'outside-code-imports-only-slice-entry', severity: SEVERITY_ERROR, from: { path: `^${root}/(app|kernel|workers)/` }, to: { path: `^${root}/slices/[^/]+/(?!(?:ui/)?index\\.ts$)` } },
    { name: 'worker-loadable-code-imports-no-ui-entry', severity: SEVERITY_ERROR, from: { path: `^${root}/(workers/|kernel/|slices/[^/]+/index\\.ts$)` }, to: { path: `^${root}/slices/[^/]+/ui/index\\.ts$` } },
    { name: 'logic-imports-neither-ui-nor-storage', severity: SEVERITY_ERROR, from: { path: `^${root}/slices/[^/]+/logic/` }, to: { path: `^${root}/slices/[^/]+/(ui|storage|worker)/` } },
    { name: 'catalog-core-stays-pure', severity: SEVERITY_ERROR, from: { path: `^${root}/slices/catalog/core/` }, to: { path: `^${root}/slices/catalog/(browser|node)/` } },
  ];
  for (const [slice_name, allowed_slices] of Object.entries(SLICE_IMPORT_TABLE)) {
    const forbidden_slices = slice_names.filter((other_name) => other_name !== slice_name && !allowed_slices.includes(other_name));
    rules.push({ name: `slice-${slice_name}-imports-only-listed-slices`, severity: SEVERITY_ERROR, from: { path: `^${root}/slices/${slice_name}/` }, to: { path: `^${root}/slices/(${forbidden_slices.join('|')})/` } });
  }
  return rules;
}
