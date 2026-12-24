export const DRIFT_SEVERITY_FAIL = 'FAIL';
export const DRIFT_SEVERITY_WARN = 'WARN';
export const DRIFT_SEVERITY_INFO = 'INFO';

/** The argument AniList picks a field's behaviour by; its description names the versions that exist. */
export const VERSION_ARGUMENT_NAME = 'version';
export const VERSION_NUMBER_PATTERN = /\d+/g;
export const NO_VERSION_NUMBER = 0;
export const INTROSPECTION_NAME_PREFIX = '__';

export const DRIFT_FILE_FORMAT_VERSION = 1;
export const COMMIT_HASH_PATTERN = /^[0-9a-f]{40}$/;
export const NO_CHANGELOG_COMMENT_ID = 0;

/** The forum thread in which AniList announces API changes. */
export const CHANGELOG_THREAD_ID = 3878;
export const CHANGELOG_THREAD_VARIABLE_NAME = 'threadId';
export const CHANGELOG_THREAD_COMMENTS_FIELD = 'threadComments';

export const DRIFT_INTROSPECTION_REQUEST_KIND = 'drift_introspection';
export const DRIFT_CHANGELOG_REQUEST_KIND = 'drift_changelog';

export const DRIFT_MESSAGE = {
  introspection_unavailable: 'introspection unavailable, the queries were not checked against the live schema',
  missing_surface: 'no used_surface.json yet: run pnpm drift:check --write-baseline and commit it',
  unreadable_changelog: 'the AniList changelog thread could not be read',
  new_changelog_comment: `read the AniList changelog: https://anilist.co/forum/thread/${String(CHANGELOG_THREAD_ID)}`,
  unreadable_docs: 'the AniList documentation repository could not be read',
  changed_docs: 'the AniList documentation changed since the saved commit (it lags the live API)',
} as const;

/** A variable value in fixture_requests.json that stands for the name given on the command line. */
export const USER_NAME_PLACEHOLDER = '{user_name}';
