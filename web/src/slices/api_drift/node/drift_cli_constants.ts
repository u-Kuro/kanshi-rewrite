/** Seen from the web package, where pnpm runs the script. */
export const CONTRACTS_DIRECTORY = '../contracts/anilist';
export const QUERY_FILE_SUFFIX = '.graphql';
export const DRIFT_SEEN_FILE_NAME = 'drift_seen.json';
export const USED_SURFACE_FILE_NAME = 'used_surface.json';
export const JSON_INDENT_SPACES = 2;

export const WRITE_BASELINE_OPTION = 'write-baseline';

export const DOCS_HEAD_URL = 'https://api.github.com/repos/AniList/ApiV2-GraphQL-Docs/commits/HEAD';
/** Asks GitHub for the bare commit hash as the answer body. */
export const COMMIT_HASH_MEDIA_TYPE = 'application/vnd.github.sha';

export const TOKEN_VARIABLE = 'GITHUB_TOKEN';
export const STEP_SUMMARY_VARIABLE = 'GITHUB_STEP_SUMMARY';
export const ENVIRONMENT_FILE_VARIABLE = 'GITHUB_ENV';
export const FULL_BUILD_LINE = 'DRIFT_FULL_BUILD=true';
export const NO_FINDING_LINE = 'no drift found';

export const FIXTURE_PLAN_FILE_NAME = 'fixture_requests.json';
export const FIXTURES_DIRECTORY_NAME = 'fixtures';
/** Never the name of a handwritten fixture, so a recording replaces none. */
export const RECORDED_FIXTURE_SUFFIX = '.recorded.json';
export const USER_NAME_OPTION = 'user-name';
export const USER_NAME_OPTION_TYPE = 'string';
export const RECORD_LINE_PREFIX = {
  written: 'wrote',
  skipped: 'skipped, needs --user-name:',
  failed: 'no data from AniList:',
} as const;
