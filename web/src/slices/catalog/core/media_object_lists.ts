import * as valibot from 'valibot';
import { MEDIA_RELATION_TYPE_VALUES } from '../../../kernel';
import { media_entry_record_schema } from './media_entry_record';
import type { media_entry_record } from './media_entry_record';
import { ANILIST_ID_FIELD, RAW_CONNECTION_FIELD, RAW_EDGE_FIELD, RAW_STUDIO_FIELD } from './media_object_adapter_constants';
import { list_or_empty, occurrences_of, plain_object_or_empty, read_enum_text, valid_elements } from './media_raw_reading';
import type { enum_text_reading, unrecognized_value_occurrence } from './media_raw_reading';

/** The field schemas of the strict media record. The adapter reads every field with the schema the record itself uses. */
export const media_record_entries = media_entry_record_schema.entries;

/** AniList may add keys to a tag, so tags are read with the strict tag fields in a schema that strips unknown keys. */
const tag_without_unknown_keys_schema = valibot.object(media_record_entries.tags.item.entries);

export interface relations_reading {
  readonly relations: media_entry_record['relations'];
  readonly unrecognized_values: readonly unrecognized_value_occurrence[];
}

interface kept_relation {
  readonly relation: media_entry_record['relations'][number];
  readonly type_reading: enum_text_reading;
}

function edge_list(raw_connection: unknown): readonly unknown[] {
  return list_or_empty(plain_object_or_empty(raw_connection)[RAW_CONNECTION_FIELD.edges]);
}

export function read_genres(raw_genres: unknown): media_entry_record['genres'] {
  return valid_elements(media_record_entries.genres.item, list_or_empty(raw_genres));
}

export function read_tags(raw_tags: unknown): media_entry_record['tags'] {
  return valid_elements(tag_without_unknown_keys_schema, list_or_empty(raw_tags));
}

/** Reads studios{edges{isMain node{name isAnimationStudio}}}. An edge that does not fit the strict studio is dropped. */
export function read_studios(raw_studios: unknown): media_entry_record['studios'] {
  const studio_candidates = edge_list(raw_studios).map((raw_edge) => {
    const edge = plain_object_or_empty(raw_edge);
    const studio = plain_object_or_empty(edge[RAW_EDGE_FIELD.node]);
    return {
      name: studio[RAW_STUDIO_FIELD.name],
      is_main: edge[RAW_EDGE_FIELD.is_main],
      is_animation_studio: studio[RAW_STUDIO_FIELD.is_animation_studio],
    };
  });
  return valid_elements(media_record_entries.studios.item, studio_candidates);
}

function read_relation_edge(raw_edge: unknown): readonly kept_relation[] {
  const edge = plain_object_or_empty(raw_edge);
  const type_reading = read_enum_text(edge[RAW_EDGE_FIELD.relation_type], MEDIA_RELATION_TYPE_VALUES, RAW_EDGE_FIELD.relation_type);
  const related_media = plain_object_or_empty(edge[RAW_EDGE_FIELD.node]);
  const parsing = valibot.safeParse(media_record_entries.relations.item, {
    relation_type: type_reading.text,
    related_media_id: related_media[ANILIST_ID_FIELD],
  });
  return parsing.success ? [{ relation: parsing.output, type_reading }] : [];
}

/** Reads relations{edges{relationType node{id}}}. An unknown relation type stays as UNRECOGNIZED and is reported. An edge without a valid media id is dropped. */
export function read_relations(raw_relations: unknown): relations_reading {
  const kept_relations = edge_list(raw_relations).flatMap(read_relation_edge);
  return {
    relations: kept_relations.map((kept_relation) => kept_relation.relation),
    unrecognized_values: occurrences_of(kept_relations.map((kept_relation) => kept_relation.type_reading)),
  };
}
