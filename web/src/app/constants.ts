import { ACTIVE_IDENTITY_STAGE, APPLICATION_IDENTITIES } from './app_identity.ts';

const ACTIVE_APPLICATION_IDENTITY = APPLICATION_IDENTITIES[ACTIVE_IDENTITY_STAGE];

export const APPLICATION_NAME = ACTIVE_APPLICATION_IDENTITY.application_name;
export const APPLICATION_ID = ACTIVE_APPLICATION_IDENTITY.application_id;
export const ROOT_ELEMENT_ID = 'app-root';
export const ENTRY_REFRESH_LOG_CODE = 'entry_refresh';
export const AIRING_REFRESH_LOG_CODE = 'airing_refresh';
