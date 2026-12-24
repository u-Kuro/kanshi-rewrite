import { MEDIA_FIELD_NAMES } from '../../../kernel';
import { CATEGORICAL_COLUMNS, MULTI_VALUE_COLUMNS } from './feature_constants';

/** The pool is reported as it is read, once per this many rows (the old worker used 500, a literal the source rules keep for the kernel). */
export const PROGRESS_ROW_INTERVAL = 512;

/** The affinity bases of a title in base order: the categories, then the multi values. The clusters follow them. */
export const AFFINITY_COLUMNS: readonly string[] = [...CATEGORICAL_COLUMNS, ...MULTI_VALUE_COLUMNS];

export const POOL_WORK_STAGE_ROWS = 'pool_rows';
export const POOL_WORK_STAGE_CLUSTERS = 'cluster_fits';
export const POOL_WORK_STAGE_KEYS = 'cluster_row_keys';

/** The multi value column whose items carry a rank: an item has one pair above its median rank and one for the rest. */
export const BANDED_COLUMN = MEDIA_FIELD_NAMES.tags;

/** The number column that orders the titles of a media group. */
export const POPULARITY_COLUMN = MEDIA_FIELD_NAMES.popularity;
