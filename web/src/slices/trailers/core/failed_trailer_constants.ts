import { MILLISECONDS_PER_MINUTE } from '../../../kernel';

const MINUTES_PER_DAY = 1440;

export const FAILED_TRAILER_STORE_NAME = 'failed_trailer';
export const FAILED_TRAILER_KEY_PATH = 'trailer_id';
/** A region block may be temporary or the region may change, so a failed video is tried again after a day. */
export const FAILED_TRAILER_RETRY_DELAY_MS = MINUTES_PER_DAY * MILLISECONDS_PER_MINUTE;
