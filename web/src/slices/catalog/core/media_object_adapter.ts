import * as valibot from 'valibot';
import {
  MEDIA_FORMAT_VALUES,
  MEDIA_RELEASE_STATUS_VALUES,
  MEDIA_SEASON_VALUES,
  MEDIA_SOURCE_VALUES,
  MEDIA_TYPE_VALUES,
} from '../../../kernel';
import { MINIMUM_COUNT } from './media_entry_constants';
import { media_entry_details_record_schema } from './media_entry_details_record';
import type { media_entry_details_record } from './media_entry_details_record';
import type { media_entry_record } from './media_entry_record';
import {
  ANILIST_ID_FIELD,
  MEDIA_ADAPTATION_KIND,
  RAW_COVER_FIELD,
  RAW_DATE_FIELD,
  RAW_MEDIA_FIELD,
  RAW_TITLE_FIELD,
  RAW_TRAILER_FIELD,
  WHOLE_MEDIA_OBJECT_FIELD,
} from './media_object_adapter_constants';
import { media_record_entries, read_genres, read_relations, read_studios, read_tags } from './media_object_lists';
import { occurrences_of, parsed_or_fallback, plain_object_or_empty, plain_object_or_null, read_enum_text, read_previous_aired_episode } from './media_raw_reading';
import type { enum_text_reading, plain_object, unrecognized_value_occurrence } from './media_raw_reading';

const details_entries = media_entry_details_record_schema.entries;
const title_entries = media_record_entries.title.entries;
const date_entries = media_record_entries.start_date.entries;
const trailer_entries = details_entries.trailer.wrapped.entries;

export interface adapted_media_object {
  readonly adaptation_kind: typeof MEDIA_ADAPTATION_KIND.adapted;
  readonly entry: media_entry_record;
  readonly details: media_entry_details_record;
  readonly unrecognized_values: readonly unrecognized_value_occurrence[];
}

export interface skipped_media_object {
  readonly adaptation_kind: typeof MEDIA_ADAPTATION_KIND.skipped;
  /** The AniList name of the first required field that is missing or invalid. */
  readonly failed_field_name: string;
  readonly media_id: media_entry_record['media_id'] | null;
}

export type media_object_adaptation = adapted_media_object | skipped_media_object;

interface required_media_fields {
  readonly media_id: media_entry_record['media_id'];
  readonly updated_at: media_entry_record['updated_at'];
  readonly type: media_entry_record['type'];
  readonly type_reading: enum_text_reading;
  readonly cover_image: media_entry_record['cover_image'];
}

function skipped_adaptation(failed_field_name: string, media_id: media_entry_record['media_id'] | null): skipped_media_object {
  return { adaptation_kind: MEDIA_ADAPTATION_KIND.skipped, failed_field_name, media_id };
}

function read_title(raw_title: unknown): media_entry_record['title'] {
  const title = plain_object_or_empty(raw_title);
  return {
    romaji: parsed_or_fallback(title_entries.romaji, title[RAW_TITLE_FIELD.romaji], null),
    english: parsed_or_fallback(title_entries.english, title[RAW_TITLE_FIELD.english], null),
    native: parsed_or_fallback(title_entries.native, title[RAW_TITLE_FIELD.native], null),
  };
}

/** A part of a date that is missing or invalid becomes null, the other parts stay. */
function read_fuzzy_date(raw_date: unknown): media_entry_record['start_date'] {
  const date = plain_object_or_empty(raw_date);
  return {
    year: parsed_or_fallback(date_entries.year, date[RAW_DATE_FIELD.year], null),
    month: parsed_or_fallback(date_entries.month, date[RAW_DATE_FIELD.month], null),
    day: parsed_or_fallback(date_entries.day, date[RAW_DATE_FIELD.day], null),
  };
}

/** A trailer on a site outside the known sites, or without an id, becomes null. An invalid thumbnail alone does not lose the trailer. */
function read_trailer(raw_trailer: unknown): media_entry_details_record['trailer'] {
  const trailer = plain_object_or_empty(raw_trailer);
  const thumbnail = parsed_or_fallback(trailer_entries.thumbnail, trailer[RAW_TRAILER_FIELD.thumbnail], null);
  return parsed_or_fallback(
    details_entries.trailer,
    { trailer_id: trailer[ANILIST_ID_FIELD], site: trailer[RAW_TRAILER_FIELD.site], thumbnail },
    null,
  );
}

function adapt_valid_media(root: plain_object, required: required_media_fields): adapted_media_object {
  const format_reading = read_enum_text(root[RAW_MEDIA_FIELD.format], MEDIA_FORMAT_VALUES, RAW_MEDIA_FIELD.format);
  const status_reading = read_enum_text(root[RAW_MEDIA_FIELD.release_status], MEDIA_RELEASE_STATUS_VALUES, RAW_MEDIA_FIELD.release_status);
  const source_reading = read_enum_text(root[RAW_MEDIA_FIELD.source], MEDIA_SOURCE_VALUES, RAW_MEDIA_FIELD.source);
  const season_reading = read_enum_text(root[RAW_MEDIA_FIELD.season], MEDIA_SEASON_VALUES, RAW_MEDIA_FIELD.season);
  const relations_reading = read_relations(root[RAW_MEDIA_FIELD.relations]);
  const entry: media_entry_record = {
    media_id: required.media_id,
    updated_at: required.updated_at,
    title: read_title(root[RAW_MEDIA_FIELD.title]),
    type: required.type,
    format: parsed_or_fallback(media_record_entries.format, format_reading.text, null),
    release_status: parsed_or_fallback(media_record_entries.release_status, status_reading.text, null),
    source: parsed_or_fallback(media_record_entries.source, source_reading.text, null),
    weighted_score: parsed_or_fallback(media_record_entries.weighted_score, root[RAW_MEDIA_FIELD.weighted_score], null),
    popularity: parsed_or_fallback(media_record_entries.popularity, root[RAW_MEDIA_FIELD.popularity], MINIMUM_COUNT),
    favourites: parsed_or_fallback(media_record_entries.favourites, root[RAW_MEDIA_FIELD.favourites], MINIMUM_COUNT),
    trending: parsed_or_fallback(media_record_entries.trending, root[RAW_MEDIA_FIELD.trending], MINIMUM_COUNT),
    id_mal: parsed_or_fallback(media_record_entries.id_mal, root[RAW_MEDIA_FIELD.id_mal], null),
    is_licensed: parsed_or_fallback(media_record_entries.is_licensed, root[RAW_MEDIA_FIELD.is_licensed], null),
    country_of_origin: parsed_or_fallback(media_record_entries.country_of_origin, root[RAW_MEDIA_FIELD.country_of_origin], null),
    start_date: read_fuzzy_date(root[RAW_MEDIA_FIELD.start_date]),
    end_date: read_fuzzy_date(root[RAW_MEDIA_FIELD.end_date]),
    season: parsed_or_fallback(media_record_entries.season, season_reading.text, null),
    season_year: parsed_or_fallback(media_record_entries.season_year, root[RAW_MEDIA_FIELD.season_year], null),
    episodes: parsed_or_fallback(media_record_entries.episodes, root[RAW_MEDIA_FIELD.episodes], null),
    previous_aired_episode: read_previous_aired_episode(root[RAW_MEDIA_FIELD.previous_aired_episode]),
    chapters: parsed_or_fallback(media_record_entries.chapters, root[RAW_MEDIA_FIELD.chapters], null),
    volumes: parsed_or_fallback(media_record_entries.volumes, root[RAW_MEDIA_FIELD.volumes], null),
    genres: read_genres(root[RAW_MEDIA_FIELD.genres]),
    tags: read_tags(root[RAW_MEDIA_FIELD.tags]),
    studios: read_studios(root[RAW_MEDIA_FIELD.studios]),
    relations: relations_reading.relations,
    cover_image: required.cover_image,
  };
  const details: media_entry_details_record = {
    media_id: required.media_id,
    description: parsed_or_fallback(details_entries.description, root[RAW_MEDIA_FIELD.description], null),
    banner_image: parsed_or_fallback(details_entries.banner_image, root[RAW_MEDIA_FIELD.banner_image], null),
    trailer: read_trailer(root[RAW_MEDIA_FIELD.trailer]),
    duration: parsed_or_fallback(details_entries.duration, root[RAW_MEDIA_FIELD.duration], null),
  };
  const enum_readings = [required.type_reading, format_reading, status_reading, source_reading, season_reading];
  return {
    adaptation_kind: MEDIA_ADAPTATION_KIND.adapted,
    entry,
    details,
    unrecognized_values: [...occurrences_of(enum_readings), ...relations_reading.unrecognized_values],
  };
}

/**
 * The one place that reads a raw AniList media object (architecture 17.1). It returns the strict entry and details records plus the enum texts it
 * did not know, or says which required field failed. Required: id, updatedAt, type and coverImage.large. Every other field falls back as D123 says.
 */
export function adapt_media_object(raw_media: unknown): media_object_adaptation {
  const root = plain_object_or_null(raw_media);
  if (root === null) {
    return skipped_adaptation(WHOLE_MEDIA_OBJECT_FIELD, null);
  }
  const media_id_parsing = valibot.safeParse(media_record_entries.media_id, root[ANILIST_ID_FIELD]);
  if (!media_id_parsing.success) {
    return skipped_adaptation(ANILIST_ID_FIELD, null);
  }
  const media_id = media_id_parsing.output;
  const updated_at_parsing = valibot.safeParse(media_record_entries.updated_at, root[RAW_MEDIA_FIELD.updated_at]);
  if (!updated_at_parsing.success) {
    return skipped_adaptation(RAW_MEDIA_FIELD.updated_at, media_id);
  }
  const type_reading = read_enum_text(root[RAW_MEDIA_FIELD.type], MEDIA_TYPE_VALUES, RAW_MEDIA_FIELD.type);
  const type_parsing = valibot.safeParse(media_record_entries.type, type_reading.text);
  if (!type_parsing.success) {
    return skipped_adaptation(RAW_MEDIA_FIELD.type, media_id);
  }
  const raw_cover = plain_object_or_empty(root[RAW_MEDIA_FIELD.cover_image]);
  const cover_parsing = valibot.safeParse(media_record_entries.cover_image, raw_cover[RAW_COVER_FIELD.large]);
  if (!cover_parsing.success) {
    return skipped_adaptation(RAW_MEDIA_FIELD.cover_image, media_id);
  }
  return adapt_valid_media(root, {
    media_id,
    updated_at: updated_at_parsing.output,
    type: type_parsing.output,
    type_reading,
    cover_image: cover_parsing.output,
  });
}
