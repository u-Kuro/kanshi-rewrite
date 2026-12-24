import { MEDIA_FIELD_NAMES } from '../../../kernel';
import { ALGORITHM_FEATURES } from '../../algorithm_filter';
import type { number_column } from './feature_constants';

/** Between the two boundaries of a middle bin: 12 - 24.5. */
export const RANGE_BOUNDS_SEPARATOR = ' - ';
/** Between a worded open end and its boundary: Under 12, 24.5 or more. */
export const RANGE_WORD_SEPARATOR = ' ';

export const MISSING_BOUNDARY_TEXT_MESSAGE = 'A bin of a number group has no boundary text.';

/** A boundary is never written with more than this many decimals, even when two boundaries are close together. */
export const RANGE_LABEL_MAX_DECIMAL_PLACES = 4;

const WHOLE_NUMBER_DECIMAL_PLACES = 0;
const SCORE_DECIMAL_PLACES = 1;
const RATE_DECIMAL_PLACES = 2;

/**
 * The decimals a boundary of each number column starts with: none for counts, minutes, years and popularity, one for the weighted score and two
 * for the favourites rate. A column that has two boundaries that would read the same gets more decimals, up to the maximum.
 */
export const NUMBER_COLUMN_LABEL_DECIMAL_PLACES: Readonly<Record<number_column, number>> = {
  [MEDIA_FIELD_NAMES.weighted_score]: SCORE_DECIMAL_PLACES,
  [MEDIA_FIELD_NAMES.popularity]: WHOLE_NUMBER_DECIMAL_PLACES,
  [ALGORITHM_FEATURES.favourites_rate]: RATE_DECIMAL_PLACES,
  [MEDIA_FIELD_NAMES.episodes]: WHOLE_NUMBER_DECIMAL_PLACES,
  [MEDIA_FIELD_NAMES.chapters]: WHOLE_NUMBER_DECIMAL_PLACES,
  [MEDIA_FIELD_NAMES.volumes]: WHOLE_NUMBER_DECIMAL_PLACES,
  [MEDIA_FIELD_NAMES.duration]: WHOLE_NUMBER_DECIMAL_PLACES,
  [ALGORITHM_FEATURES.tags_count]: WHOLE_NUMBER_DECIMAL_PLACES,
  [ALGORITHM_FEATURES.genres_count]: WHOLE_NUMBER_DECIMAL_PLACES,
  [ALGORITHM_FEATURES.studios_main_count]: WHOLE_NUMBER_DECIMAL_PLACES,
  [ALGORITHM_FEATURES.studios_credited_count]: WHOLE_NUMBER_DECIMAL_PLACES,
  [ALGORITHM_FEATURES.relations_count]: WHOLE_NUMBER_DECIMAL_PLACES,
  [MEDIA_FIELD_NAMES.season_year]: WHOLE_NUMBER_DECIMAL_PLACES,
};
