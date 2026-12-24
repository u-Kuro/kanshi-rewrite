import eslint_javascript from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

const MAXIMUM_FILE_LINES = 300;
const MAXIMUM_COMPLEXITY = 10;
const MINIMUM_IDENTIFIER_LENGTH = 3;
const ALLOWED_UNUSED_NAME_PATTERN = '^_(unused)?$';
const IGNORED_NUMBERS = [-1, 0, 1];
const VAGUE_IDENTIFIERS = ['data', 'info', 'item', 'items', 'temp', 'tmp', 'obj', 'val', 'res', 'req', 'ctx', 'cb', 'fn', 'arr', 'str', 'num', 'el'];

const DOM_OWNED_MEMBER_PATTERN = '^(postMessage|addEventListener|removeEventListener)$';

const forbid_underscores = {
  leadingUnderscore: 'forbid',
  trailingUnderscore: 'forbid',
  filter: { regex: ALLOWED_UNUSED_NAME_PATTERN, match: false },
};

const naming_convention = [
  'error',
  { selector: 'default', format: ['snake_case'], ...forbid_underscores },
  { selector: 'typeMethod', format: null, filter: { regex: DOM_OWNED_MEMBER_PATTERN, match: true } },
  { selector: 'variable', modifiers: ['const'], format: ['snake_case', 'UPPER_CASE'], ...forbid_underscores },
  { selector: 'typeLike', format: ['snake_case'], ...forbid_underscores },
  { selector: 'enumMember', format: ['snake_case'], ...forbid_underscores },
  { selector: 'import', format: ['snake_case', 'camelCase', 'PascalCase', 'UPPER_CASE'] },
  { selector: ['property', 'method'], modifiers: ['requiresQuotes'], format: null },
];

const TOOL_OWNED_PROPERTY_PATTERN = '^(enforceConst|ignoreEnums|ignoreReadonlyClassProperties|ignoreTypeIndexes|languageOptions|parserOptions|projectService|tsconfigRootDir|skipBlankLines|skipComments|leadingUnderscore|trailingUnderscore|withFileTypes|doNotFollow|tsPreCompilationDeps|ruleSet|customSyntax|ignoreFiles|overrideConfig|overrideConfigFile|allowEmptyInput|pathNot|allowPositionals|crlfDelay|Accept|Authorization)$';
const TOOL_OWNED_SHORT_NAMES = ['to'];
/** For the files that answer as a web API, whose owner names the fields. */
const API_ANSWERING_SHORT_NAMES = [...TOOL_OWNED_SHORT_NAMES, 'id'];
const FAKE_GITHUB_FILES_PATTERNS = ['tools/release/initial_data_publisher.test.mjs', 'tools/release/local_releases.mjs'];

const VITE_OWNED_PROPERTY_PATTERN = '^transformIndexHtml$';

/** Names that AniList and Playwright own, in the smoke run that answers as one and drives the other. */
const SMOKE_OWNED_PROPERTY_PATTERN = '^(contentType|executablePath|pageInfo|hasNextPage|airingSchedules|progressVolumes|hasNextChunk|isCustomList|updatedAt|MediaListCollection|LatestChange|HighestMediaId|Viewer|UserList|UserUpdatedAt|User|Page)$';
const SMOKE_FILES_PATTERN = 'tools/smoke/**/*.mjs';

function owned_property_naming(property_name_pattern) {
  return { selector: ['objectLiteralProperty', 'objectLiteralMethod'], format: null, filter: { regex: property_name_pattern, match: true } };
}

const tool_owned_naming = owned_property_naming(TOOL_OWNED_PROPERTY_PATTERN);
const vite_owned_naming = owned_property_naming(VITE_OWNED_PROPERTY_PATTERN);

function create_naming_rules(extra_naming_entries, extra_short_names) {
  return {
    '@typescript-eslint/naming-convention': [...naming_convention, ...extra_naming_entries],
    'id-length': ['error', { min: MINIMUM_IDENTIFIER_LENGTH, exceptions: ['_', ...extra_short_names] }],
    'id-denylist': ['error', ...VAGUE_IDENTIFIERS],
  };
}

const BASE_IGNORED_PATTERNS = ['**/node_modules/**', '**/dist/**'];
const BAD_SAMPLES_PATTERN = 'tools/lint/samples/**/bad/**';
const WLEARN_DECLARATION_FILE_PATTERN = '**/wlearn_xgboost_module.d.ts';

export function create_eslint_config(repository_root, { lint_bad_samples = false } = {}) {
  const ignored_patterns = [
    ...BASE_IGNORED_PATTERNS,
    ...(lint_bad_samples ? [] : [BAD_SAMPLES_PATTERN]),
  ];
  return defineConfig([
    { ignores: ignored_patterns },
    {
      files: ['**/*.ts'],
      extends: [eslint_javascript.configs.recommended, tseslint.configs.strictTypeChecked],
      languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: repository_root } },
      rules: {
        ...create_naming_rules([vite_owned_naming], []),
        '@typescript-eslint/no-magic-numbers': ['error', { ignore: IGNORED_NUMBERS, ignoreEnums: true, ignoreReadonlyClassProperties: true, ignoreTypeIndexes: true, enforceConst: true }],
        'max-lines': ['error', { max: MAXIMUM_FILE_LINES, skipBlankLines: true, skipComments: true }],
        complexity: ['error', MAXIMUM_COMPLEXITY],
      },
    },
    {
      files: [WLEARN_DECLARATION_FILE_PATTERN],
      rules: { '@typescript-eslint/naming-convention': 'off' },
    },
    {
      files: ['**/*.mjs'],
      languageOptions: { parser: tseslint.parser },
      plugins: { '@typescript-eslint': tseslint.plugin },
      rules: create_naming_rules([tool_owned_naming], TOOL_OWNED_SHORT_NAMES),
    },
    {
      files: [SMOKE_FILES_PATTERN],
      rules: create_naming_rules([tool_owned_naming, owned_property_naming(SMOKE_OWNED_PROPERTY_PATTERN)], API_ANSWERING_SHORT_NAMES),
    },
    {
      files: FAKE_GITHUB_FILES_PATTERNS,
      rules: create_naming_rules([tool_owned_naming], API_ANSWERING_SHORT_NAMES),
    },
  ]);
}
