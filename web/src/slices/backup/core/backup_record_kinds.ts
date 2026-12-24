// The record kinds the web writes into a backup file, one per kind of user data, and the format version of the file.
export const BACKUP_RECORD_KINDS = {
  category: 'category',
  custom_dislike: 'custom_dislike',
  feature_selection: 'feature_selection',
  setting: 'setting',
} as const;

export type backup_record_kind = (typeof BACKUP_RECORD_KINDS)[keyof typeof BACKUP_RECORD_KINDS];

export const BACKUP_FORMAT_VERSION = 1;

/** Record kinds only the phone writes (U11). The web counts them and never loads them, to save memory. The name is an assumption until the airing slice fixes it (Q12). */
export const PHONE_ONLY_BACKUP_RECORD_KINDS = {
  airing_user_state: 'airing_user_state',
} as const;
