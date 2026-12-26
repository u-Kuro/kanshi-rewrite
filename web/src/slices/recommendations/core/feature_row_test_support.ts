import { MEDIA_RELEASE_STATUS, MEDIA_SOURCE } from '../../../kernel';
import { FORMAT_TV } from './media_score_modes_constants';
import { RELATION_TYPE_SEQUEL, RELATION_TYPE_SIDE_STORY } from './training_rows_constants';
import { FALL_SEASON_NAME } from './decimal_season_year_constants';
import type { feature_media, feature_studio, feature_tag } from './feature_media';
import { MEDIA_TYPE_ANIME, MULTI_VALUE_COLUMNS, NUMBER_COLUMNS } from './feature_constants';
import type { multi_value_column, number_column } from './feature_constants';
import { build_feature_row } from './feature_row';
import type { feature_row } from './feature_row';

export const NOTHING_FILTERED = { excluded_features: [], value_choices: [] };

export const MEDIA_ID = 7391;
export const WEIGHTED_SCORE = 80;
export const POPULARITY = 4321;
export const FAVOURITES = 5039;
export const EPISODES = 26;
export const DURATION_MINUTES = 3217;
export const DECIMAL_SEASON_YEAR = 2005.5;
export const TAG_RANK_HIGH = 90;
export const TAG_RANK_LOW = 47;
export const UNKNOWN = Number.NaN;

export const SEASON_FALL = FALL_SEASON_NAME;
export const COUNTRY_JAPAN = 'JP';
export const STATUS_FINISHED = MEDIA_RELEASE_STATUS.finished;
export const SOURCE_LIGHT_NOVEL = MEDIA_SOURCE.light_novel;
export const GENRE_ACTION = 'Action';
export const GENRE_DRAMA = 'Drama';
export const TAG_MECHA = 'Mecha';
export const TAG_SPACE = 'Space';
export const STUDIO_FIRST = 'Studio A';
export const STUDIO_SECOND = 'Studio B';
export const RELATION_SEQUEL = RELATION_TYPE_SEQUEL;
export const RELATION_SIDE_STORY = RELATION_TYPE_SIDE_STORY;

export const BASE_NUMBER_FIELDS = {
  weighted_score: WEIGHTED_SCORE,
  popularity: POPULARITY,
  episodes: EPISODES,
  duration: DURATION_MINUTES,
} as const;

export const BASE_CATEGORY_FIELDS = {
  media_type: MEDIA_TYPE_ANIME,
  format: FORMAT_TV,
  season: SEASON_FALL,
  country: COUNTRY_JAPAN,
  release_status: STATUS_FINISHED,
} as const;

export const TAG_MECHA_ENTRY: feature_tag = { name: TAG_MECHA, rank: TAG_RANK_HIGH };
export const TAG_SPACE_ENTRY: feature_tag = { name: TAG_SPACE, rank: TAG_RANK_LOW };
export const STUDIO_FIRST_MAIN: feature_studio = { name: STUDIO_FIRST, is_main: true };
export const STUDIO_FIRST_CREDITED: feature_studio = { name: STUDIO_FIRST, is_main: false };
export const STUDIO_SECOND_CREDITED: feature_studio = { name: STUDIO_SECOND, is_main: false };

export const BASE_GENRES: readonly string[] = [GENRE_ACTION, GENRE_DRAMA];
export const BASE_TAGS: readonly feature_tag[] = [TAG_MECHA_ENTRY, TAG_SPACE_ENTRY];
export const BASE_STUDIOS: readonly feature_studio[] = [STUDIO_FIRST_MAIN, STUDIO_SECOND_CREDITED];
export const BASE_RELATION_TYPES: readonly string[] = [RELATION_SEQUEL, RELATION_SEQUEL, RELATION_SIDE_STORY];

export const BASE_MEDIA: feature_media = {
  media_id: MEDIA_ID,
  ...BASE_CATEGORY_FIELDS,
  source: SOURCE_LIGHT_NOVEL,
  ...BASE_NUMBER_FIELDS,
  favourites: FAVOURITES,
  chapters: null,
  volumes: null,
  start_year: null,
  start_month: null,
  start_day: null,
  season_year: null,
  genres: [...BASE_GENRES],
  tags: [...BASE_TAGS],
  studios: [...BASE_STUDIOS],
  relation_types: [...BASE_RELATION_TYPES],
};

export function media_with(overrides: Partial<feature_media>): feature_media {
  return { ...BASE_MEDIA, ...overrides };
}

export function row_of(overrides: Partial<feature_media>): feature_row {
  return build_feature_row(media_with(overrides), DECIMAL_SEASON_YEAR);
}

export function number_of(row: feature_row, column: number_column): number | undefined {
  return row.numbers[NUMBER_COLUMNS.indexOf(column)];
}

export function multi_values_of(row: feature_row, column: multi_value_column): readonly string[] | undefined {
  return row.multi_values[MULTI_VALUE_COLUMNS.indexOf(column)];
}

export function items_by_position<produced_value>(value_count: number, value_at: (position: number) => produced_value): produced_value[] {
  return Array.from({ length: value_count }, (_unused, position) => value_at(position));
}

export function positions_below(position_count: number): number[] {
  return items_by_position(position_count, (position) => position);
}

export function leading_number_columns<sliced>(column_values: { slice: (start: number, end: number) => sliced }): sliced {
  return column_values.slice(0, NUMBER_COLUMNS.length);
}

export function rows_for_media(media_ids: readonly number[]) {
  return media_ids.map((media_id) => row_of({ media_id }));
}
