import { VALID_MEDIA_DETAILS_RECORD, VALID_MEDIA_ENTRY_RECORD, VALID_MEDIA_TRAILER } from './media_entry_fixtures_test_support';
import { adapt_media_object } from './media_object_adapter';
import type { adapted_media_object } from './media_object_adapter';
import {
  ANILIST_ID_FIELD,
  MEDIA_ADAPTATION_KIND,
  RAW_CONNECTION_FIELD,
  RAW_COVER_FIELD,
  RAW_EDGE_FIELD,
  RAW_PREVIOUS_AIRING_FIELD, RAW_MEDIA_FIELD,
  RAW_STUDIO_FIELD,
  RAW_TRAILER_FIELD,
} from './media_object_adapter_constants';
import type { plain_object } from './media_raw_reading';

/** AniList wraps a list of related things as { edges: [...] }. */
export function connection_of(edges: readonly unknown[]): plain_object {
  return { [RAW_CONNECTION_FIELD.edges]: edges };
}

/** One relations edge as AniList answers it: the relation type and the related media id. */
export function raw_relation_edge(relation_type: unknown, related_media_id: unknown): plain_object {
  return { [RAW_EDGE_FIELD.relation_type]: relation_type, [RAW_EDGE_FIELD.node]: { [ANILIST_ID_FIELD]: related_media_id } };
}

const record = VALID_MEDIA_ENTRY_RECORD;
const details = VALID_MEDIA_DETAILS_RECORD;

/** The Cowboy Bebop object in AniList names. Adapting it must give back exactly the two shared strict records. */
export const RAW_MEDIA: plain_object = {
  [ANILIST_ID_FIELD]: record.media_id,
  [RAW_MEDIA_FIELD.updated_at]: record.updated_at,
  [RAW_MEDIA_FIELD.title]: record.title,
  [RAW_MEDIA_FIELD.type]: record.type,
  [RAW_MEDIA_FIELD.format]: record.format,
  [RAW_MEDIA_FIELD.release_status]: record.release_status,
  [RAW_MEDIA_FIELD.source]: record.source,
  [RAW_MEDIA_FIELD.weighted_score]: record.weighted_score,
  [RAW_MEDIA_FIELD.popularity]: record.popularity,
  [RAW_MEDIA_FIELD.favourites]: record.favourites,
  [RAW_MEDIA_FIELD.trending]: record.trending,
  [RAW_MEDIA_FIELD.id_mal]: record.id_mal,
  [RAW_MEDIA_FIELD.is_licensed]: record.is_licensed,
  [RAW_MEDIA_FIELD.country_of_origin]: record.country_of_origin,
  [RAW_MEDIA_FIELD.start_date]: record.start_date,
  [RAW_MEDIA_FIELD.end_date]: record.end_date,
  [RAW_MEDIA_FIELD.season]: record.season,
  [RAW_MEDIA_FIELD.season_year]: record.season_year,
  [RAW_MEDIA_FIELD.episodes]: record.episodes,
  [RAW_MEDIA_FIELD.previous_aired_episode]: { [RAW_PREVIOUS_AIRING_FIELD.episode]: record.previous_aired_episode },
  [RAW_MEDIA_FIELD.chapters]: record.chapters,
  [RAW_MEDIA_FIELD.volumes]: record.volumes,
  [RAW_MEDIA_FIELD.duration]: details.duration,
  [RAW_MEDIA_FIELD.genres]: record.genres,
  [RAW_MEDIA_FIELD.tags]: record.tags,
  [RAW_MEDIA_FIELD.studios]: connection_of(
    record.studios.map((studio) => ({
      [RAW_EDGE_FIELD.is_main]: studio.is_main,
      [RAW_EDGE_FIELD.node]: { [RAW_STUDIO_FIELD.name]: studio.name, [RAW_STUDIO_FIELD.is_animation_studio]: studio.is_animation_studio },
    })),
  ),
  [RAW_MEDIA_FIELD.relations]: connection_of(record.relations.map((relation) => raw_relation_edge(relation.relation_type, relation.related_media_id))),
  [RAW_MEDIA_FIELD.cover_image]: { [RAW_COVER_FIELD.large]: record.cover_image },
  [RAW_MEDIA_FIELD.banner_image]: details.banner_image,
  [RAW_MEDIA_FIELD.description]: details.description,
  [RAW_MEDIA_FIELD.trailer]: {
    [ANILIST_ID_FIELD]: VALID_MEDIA_TRAILER.trailer_id,
    [RAW_TRAILER_FIELD.site]: VALID_MEDIA_TRAILER.site,
    [RAW_TRAILER_FIELD.thumbnail]: VALID_MEDIA_TRAILER.thumbnail,
  },
};

export function raw_media_with(changes: plain_object): plain_object {
  return { ...RAW_MEDIA, ...changes };
}

export function raw_media_without(removed_field_name: string): plain_object {
  return Object.fromEntries(Object.entries(RAW_MEDIA).filter(([raw_field_name]) => raw_field_name !== removed_field_name));
}

/** Adapts a raw media object that must not be skipped. A skip fails the test with the name of the field that failed. */
export function adapt_expecting_success(raw_media: unknown): adapted_media_object {
  const adaptation = adapt_media_object(raw_media);
  if (adaptation.adaptation_kind === MEDIA_ADAPTATION_KIND.skipped) {
    throw new Error(adaptation.failed_field_name);
  }
  return adaptation;
}

/** Adapts the baseline raw media with some fields replaced. The result must not be a skip. */
export function adapt_with_changes(changes: plain_object): adapted_media_object {
  return adapt_expecting_success(raw_media_with(changes));
}
