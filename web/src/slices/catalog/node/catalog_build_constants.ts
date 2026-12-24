export const OUTPUT_DIRECTORY_OPTION = 'output';
export const LAST_MEDIA_ID_OPTION = 'last-media-id';
export const PARTIAL_FILE_SUFFIX = '.partial';
const TEXT_OPTION_TYPE = 'string';
export const TEXT_OPTION = { type: TEXT_OPTION_TYPE } as const;
export const FILE_OPTION = 'file';
export const PREVIOUS_FILE_OPTION = 'previous-file';
export const USAGE_MESSAGE = `usage: catalog:build --${OUTPUT_DIRECTORY_OPTION} <directory> [--${PREVIOUS_FILE_OPTION} <path>] [--${LAST_MEDIA_ID_OPTION} <id>]`;
/** Why a build read the whole catalog instead of only what changed. */
export const FULL_BUILD_REASON = {
  no_previous_file: 'no_previous_file',
  limited_run: 'limited_run',
  unusable_previous_file: 'unusable_previous_file',
  changed_query: 'changed_query',
  new_month: 'new_month',
  too_many_changes: 'too_many_changes',
} as const;
/** The year and month at the start of a release label. */
export const RELEASE_LABEL_MONTH_LENGTH = 'YYYY.MM'.length;
export const VALIDATE_USAGE_MESSAGE = `usage: catalog:validate --${FILE_OPTION} <path> [--${PREVIOUS_FILE_OPTION} <path>]`;
/** A new file may hold this share of the published counts at the least. */
export const MINIMUM_RECORD_COUNT_RATIO = 0.98;
