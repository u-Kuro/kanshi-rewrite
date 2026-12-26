import { MEDIA_TYPE_VALUES } from '../kernel';
import { excluded_features_of, read_algorithm_filter_records } from '../slices/algorithm_filter';
import { read_active_catalog_records } from '../slices/catalog';
import type { media_entry_record } from '../slices/catalog';
import { DEFAULT_TRAINING_PARAMS } from '../slices/recommendations';
import type { build_recommendations_request } from '../slices/recommendations';
import { read_user_list } from '../slices/user_list';

type feature_media = build_recommendations_request['pool'][number];

/** What the model reads of one catalog entry (D90); undefined for a media type this release does not know. */
function to_feature_media(entry: media_entry_record, duration: number | null): feature_media | undefined {
  const media_type = MEDIA_TYPE_VALUES.find((known_type) => known_type === entry.type);
  if (media_type === undefined) {
    return undefined;
  }
  return {
    media_id: entry.media_id,
    media_type,
    format: entry.format,
    season: entry.season,
    country: entry.country_of_origin,
    release_status: entry.release_status,
    source: entry.source,
    weighted_score: entry.weighted_score,
    popularity: entry.popularity,
    favourites: entry.favourites,
    episodes: entry.episodes,
    chapters: entry.chapters,
    volumes: entry.volumes,
    duration,
    start_year: entry.start_date.year,
    start_month: entry.start_date.month,
    start_day: entry.start_date.day,
    season_year: entry.season_year,
    genres: entry.genres,
    tags: entry.tags.map(({ name, rank }) => ({ name, rank })),
    studios: entry.studios.map(({ name, is_main }) => ({ name, is_main })),
    relation_types: entry.relations.map(({ relation_type }) => relation_type),
  };
}

/** One build request from what is stored: every catalog title is ranked, and the listed ones with their scores teach the model. */
export async function read_build_request(database: IDBDatabase): Promise<build_recommendations_request> {
  const [filter_records, catalog, user_list] = await Promise.all([
    read_algorithm_filter_records(database),
    read_active_catalog_records(database),
    read_user_list(database),
  ]);
  const durations = new Map(catalog.details.map((details) => [details.media_id, details.duration]));
  const pool = catalog.entries.flatMap((entry) => to_feature_media(entry, durations.get(entry.media_id) ?? null) ?? []);
  const pool_by_id = new Map(pool.map((media) => [media.media_id, media]));
  const relations_by_id = new Map(catalog.entries.map((entry) => [entry.media_id, entry.relations]));
  // The three lists below stay in step: the model picks training rows by their position.
  const listed = user_list.entries.flatMap(({ media_id, score }) => {
    const media = pool_by_id.get(media_id);
    return media === undefined ? [] : [{ media, score }];
  });
  return {
    pool,
    user_media: listed.map(({ media }) => media),
    user_scores: listed.map(({ score }) => score),
    params: DEFAULT_TRAINING_PARAMS,
    training_entries: listed.map(({ media, score }) => ({
      media_id: media.media_id,
      score,
      popularity: media.popularity,
      relation_edges: [...(relations_by_id.get(media.media_id) ?? [])],
    })),
    excluded_features: excluded_features_of(filter_records),
    value_choices: filter_records,
  };
}
