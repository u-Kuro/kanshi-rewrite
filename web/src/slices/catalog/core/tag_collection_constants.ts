export const TAG_COLLECTION_REQUEST_KIND = 'tag_collection';
export const TAG_COLLECTION_META_KEY = 'tag_collection';
export const TAG_COLLECTION_FORMAT_VERSION = 1;
export const TAG_ANSWER_FIELD = 'MediaTagCollection';

/** Thirty days: tag descriptions rarely change (refresh_policy.md, tag_collection_age). */
export const TAG_COLLECTION_AGE_MILLISECONDS = 2_592_000_000;

/** One day: how soon a shown tag that the copy does not know may ask again, so an unknown name cannot ask on every opening. */
export const UNKNOWN_TAG_RETRY_MILLISECONDS = 86_400_000;
