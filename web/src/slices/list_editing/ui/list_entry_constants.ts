import { FEATURE_LABEL_KEYS, MEDIA_TYPE, type label_key } from '../../../kernel';
import { USER_LIST_STATUSES, type user_list_entry_record } from '../../user_list';
import { SAVE_LIST_ENTRY_OUTCOME } from '../core/save_list_entry_constants';

export type listed_media_type = (typeof MEDIA_TYPE)[keyof typeof MEDIA_TYPE];

export const LIST_ENTRY_CLASS_NAMES = {
  summary: 'list_entry_summary',
  drawer: 'list_entry_drawer',
  handle: 'list_entry_drawer_handle',
  field: 'list_entry_drawer_field',
} as const;

const SHARED_STATUS_LABEL_KEYS = {
  [USER_LIST_STATUSES.planning]: 'list_status_planning',
  [USER_LIST_STATUSES.completed]: 'list_status_completed',
  [USER_LIST_STATUSES.dropped]: 'list_status_dropped',
  [USER_LIST_STATUSES.paused]: 'list_status_paused',
} as const;

export const LIST_STATUS_LABEL_KEYS = {
  [MEDIA_TYPE.anime]: {
    ...SHARED_STATUS_LABEL_KEYS,
    [USER_LIST_STATUSES.current]: 'list_status_watching',
    [USER_LIST_STATUSES.repeating]: 'list_status_rewatching',
  },
  [MEDIA_TYPE.manga]: {
    ...SHARED_STATUS_LABEL_KEYS,
    [USER_LIST_STATUSES.current]: 'list_status_reading',
    [USER_LIST_STATUSES.repeating]: 'list_status_rereading',
  },
} as const satisfies Record<listed_media_type, Record<user_list_entry_record['list_status'], label_key>>;

export const PROGRESS_LABEL_KEYS = {
  [MEDIA_TYPE.anime]: FEATURE_LABEL_KEYS.episodes,
  [MEDIA_TYPE.manga]: FEATURE_LABEL_KEYS.chapters,
} as const satisfies Record<listed_media_type, label_key>;

export const SAVE_FAILURE_LABEL_KEYS = {
  [SAVE_LIST_ENTRY_OUTCOME.sign_in_required]: 'save_needs_sign_in',
  [SAVE_LIST_ENTRY_OUTCOME.rejected]: 'save_rejected',
  [SAVE_LIST_ENTRY_OUTCOME.not_saved]: 'save_not_saved',
} as const;
