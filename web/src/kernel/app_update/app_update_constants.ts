export const APP_UPDATE_STATUS_CURRENT = 'current';
export const APP_UPDATE_STATUS_AVAILABLE = 'available';
export const APP_UPDATE_STATUS_REQUIRED = 'required';
export const APP_UPDATE_STATUSES = [
  APP_UPDATE_STATUS_CURRENT,
  APP_UPDATE_STATUS_AVAILABLE,
  APP_UPDATE_STATUS_REQUIRED,
] as const;
export type app_update_status = (typeof APP_UPDATE_STATUSES)[number];
