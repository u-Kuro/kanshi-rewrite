import { APP_UPDATE_STATUS_AVAILABLE, APP_UPDATE_STATUS_REQUIRED, NOTICE_SEVERITY_INFO, NOTICE_SEVERITY_WARNING } from '../../../kernel';

export const APP_UPDATE_NOTICE_CAUSE = 'app_update';

/** What the web shows for each status that asks for an update. */
export const APP_UPDATE_NOTICES = {
  [APP_UPDATE_STATUS_AVAILABLE]: { label: 'reload_for_update_available', severity: NOTICE_SEVERITY_INFO },
  [APP_UPDATE_STATUS_REQUIRED]: { label: 'reload_for_update_required', severity: NOTICE_SEVERITY_WARNING },
} as const;
