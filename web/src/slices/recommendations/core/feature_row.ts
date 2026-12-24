import { CATEGORICAL_COLUMNS, MULTI_VALUE_COLUMNS, NUMBER_COLUMNS, ZERO_IS_REAL_NUMBER_COLUMNS } from './feature_constants';
import type { categorical_column, multi_value_column, number_column } from './feature_constants';
import type { feature_media, feature_studio, feature_tag } from './feature_media';

/** One title as a row. Numbers, categories and multi values follow the order of the column lists in feature_constants. */
export type feature_row = {
  readonly media_id: number;
  /** NaN means unknown. */
  readonly numbers: readonly number[];
  readonly categories: readonly (string | null)[];
  readonly multi_values: readonly (readonly string[])[];
  /** The tag ranks, in the order of the tags multi value. */
  readonly tag_weights: readonly number[];
  /** How many relation edges each relation type has, in the order of the relations multi value. */
  readonly relation_weights: readonly number[];
};

const UNKNOWN_NUMBER = Number.NaN;

function number_or_unknown(value: number | null): number {
  return value ?? UNKNOWN_NUMBER;
}

function favourites_rate_of(favourites: number | null, popularity: number | null): number {
  if (favourites === null || popularity === null || popularity <= 0) return UNKNOWN_NUMBER;
  return favourites / popularity;
}

function zero_to_unknown(column: number_column, value: number): number {
  return value === 0 && !ZERO_IS_REAL_NUMBER_COLUMNS.has(column) ? UNKNOWN_NUMBER : value;
}

function count_by_value(values: readonly string[]): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

function rank_by_tag_name(tags: readonly feature_tag[]): ReadonlyMap<string, number> {
  const ranks = new Map<string, number>();
  for (const tag of tags) ranks.set(tag.name, tag.rank);
  return ranks;
}

function main_flag_by_studio_name(studios: readonly feature_studio[]): ReadonlyMap<string, boolean> {
  const main_flags = new Map<string, boolean>();
  for (const studio of studios) main_flags.set(studio.name, studio.is_main);
  return main_flags;
}

function studio_names_with_role(main_flags: ReadonlyMap<string, boolean>, is_main: boolean): readonly string[] {
  return [...main_flags].filter(([, main_flag]) => main_flag === is_main).map(([studio_name]) => studio_name);
}

/** Port of the old flattenMedia under D89; decimal_season_year comes from a separate function (P6c1b). */
export function build_feature_row(media: feature_media, decimal_season_year: number): feature_row {
  const relation_counts = count_by_value(media.relation_types);
  const tag_ranks = rank_by_tag_name(media.tags);
  const main_flags = main_flag_by_studio_name(media.studios);
  const studios_main = studio_names_with_role(main_flags, true);
  const studios_credited = studio_names_with_role(main_flags, false);

  const number_values: Readonly<Record<number_column, number>> = {
    weighted_score: number_or_unknown(media.weighted_score),
    popularity: number_or_unknown(media.popularity),
    favourites_rate: favourites_rate_of(media.favourites, media.popularity),
    episodes: number_or_unknown(media.episodes),
    chapters: number_or_unknown(media.chapters),
    volumes: number_or_unknown(media.volumes),
    duration: number_or_unknown(media.duration),
    tags_count: media.tags.length,
    genres_count: media.genres.length,
    studios_main_count: studios_main.length,
    studios_credited_count: studios_credited.length,
    relations_count: media.relation_types.length,
    season_year: decimal_season_year,
  };
  const category_values: Readonly<Record<categorical_column, string | null>> = {
    media_type: media.media_type,
    format: media.format,
    season: media.season,
    country: media.country,
    release_status: media.release_status,
    origin: media.source,
  };
  const multi_value_lists: Readonly<Record<multi_value_column, readonly string[]>> = {
    genres: media.genres,
    tags: [...tag_ranks.keys()],
    relations: [...relation_counts.keys()],
    studios_main,
    studios_credited,
  };

  return {
    media_id: media.media_id,
    numbers: NUMBER_COLUMNS.map((column) => zero_to_unknown(column, number_values[column])),
    categories: CATEGORICAL_COLUMNS.map((column) => category_values[column]),
    multi_values: MULTI_VALUE_COLUMNS.map((column) => multi_value_lists[column]),
    tag_weights: [...tag_ranks.values()],
    relation_weights: [...relation_counts.values()],
  };
}
