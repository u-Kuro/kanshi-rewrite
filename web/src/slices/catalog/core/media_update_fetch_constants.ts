import { MEDIA_ID_WINDOW_SIZE } from './media_page_fetch_constants';

/**
 * AniList counts updatedAt in seconds and may answer a listing from a cache, so a change can show up a while after its
 * time. Updates therefore read this far behind the sync mark. UNVERIFIED size.
 */
export const UPDATE_OVERLAP_SECONDS = 86_400;

/** How many old ids one update reads again. One window costs about twenty requests. UNVERIFIED size. */
export const RECHECK_ID_COUNT = MEDIA_ID_WINDOW_SIZE;
