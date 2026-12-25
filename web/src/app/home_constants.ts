import { FEATURE_LABEL_KEYS, FILTER_FIELD_LABEL_KEYS } from '../kernel';
/** Fixed, so that the first category is stored once however many times the home screen loads. */
export const DEFAULT_CATEGORY_ID = 'default_category';
/** Matches no category, so the first one is shown until the person chooses. */
export const NO_CHOSEN_CATEGORY_ID = '';
/** Date counts months from 0, the calendar from 1. */
export const MONTH_NUMBER_OFFSET = 1;
export const FILTER_DIALOG_CLASS_NAME = 'home_filter_dialog';
export const HOME_MENU_CLASS_NAME = 'home_menu';
export const HOME_SCREEN_DIALOG_CLASS_NAME = 'home_screen_dialog';

export const BACKUP_FILE_NAME_STEM = 'kanshi_backup';
export const BACKUP_FILE_EXTENSION = '.gzip';

/** The label of each field a list edit can change. */
export const LIST_EDIT_FIELD_LABELS = {
  list_status: 'status_field',
  score: FILTER_FIELD_LABEL_KEYS.score,
  progress: 'progress_field',
  progress_volumes: FEATURE_LABEL_KEYS.volumes,
} as const;
export const LIST_EDIT_FIELD_SEPARATOR = ', ';
export const LIST_EDIT_LOG_CODE = 'list_edit';
/** Names the first download in the log and as the cause of its notice. */
export const FIRST_CATALOG_CODE = 'first_catalog';
export const NO_STATUS_TEXT = '';
/** Names an update run in the log. */
export const UPDATE_RUN_LOG_CODE = 'update_run';
