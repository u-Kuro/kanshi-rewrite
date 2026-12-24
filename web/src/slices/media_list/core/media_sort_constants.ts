import { MEDIA_FIELD_NAMES, SORT_KEY_ADJUSTED_SCORE, SORT_KEY_FAVOURITES, SORT_KEY_POPULARITY, SORT_KEY_SCORE, SORT_KEY_TRENDING, SORT_KEY_USER_SCORE, SORT_KEY_WEIGHTED_SCORE } from '../../../kernel';
import type { media_sort_value_name } from './media_sort_values';

// The names of the numbers that a sort chain reads: the fields of media_sort_values.
export const SORT_VALUE_MEDIA_ID = MEDIA_FIELD_NAMES.media_id satisfies media_sort_value_name;
export const SORT_VALUE_ADJUSTED_SCORE = SORT_KEY_ADJUSTED_SCORE satisfies media_sort_value_name;
export const SORT_VALUE_SCORE = SORT_KEY_SCORE satisfies media_sort_value_name;
export const SORT_VALUE_WEIGHTED_SCORE = SORT_KEY_WEIGHTED_SCORE satisfies media_sort_value_name;
export const SORT_VALUE_USER_SCORE = SORT_KEY_USER_SCORE satisfies media_sort_value_name;
export const SORT_VALUE_POPULARITY = SORT_KEY_POPULARITY satisfies media_sort_value_name;
export const SORT_VALUE_TRENDING = SORT_KEY_TRENDING satisfies media_sort_value_name;
export const SORT_VALUE_FAVOURITES = SORT_KEY_FAVOURITES satisfies media_sort_value_name;
export const SORT_VALUE_START_TIME = 'start_time' satisfies media_sort_value_name;
export const SORT_VALUE_UPDATED_TIME = 'updated_time' satisfies media_sort_value_name;
export const SORT_VALUE_ADDED_TIME = 'added_time' satisfies media_sort_value_name;
