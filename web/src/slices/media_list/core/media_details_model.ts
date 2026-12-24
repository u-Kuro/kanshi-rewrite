import { MEDIA_TYPE, TRAILER_SITE, type label_key } from '../../../kernel';
import type { media_entry_details_record, media_entry_record } from '../../catalog';
import { build_trailer_search_url, build_trailer_watch_url } from '../../trailers';
import { build_anilist_page_url } from './media_anilist_page_url';
import { create_media_card_model, type media_card_model } from './media_card_model';
import { find_media_format_label_key, find_media_release_status_label_key, find_media_season_label_key } from './media_fact_label_keys';
import type { media_filter_subject } from './media_filter_subject';
import type { hidden_media_view } from './media_filter_hidden';

/** What the details popup shows: the card of the entry and the facts only the popup lists. */
export interface media_details_model extends media_card_model {
  readonly popularity: number;
  readonly format_label_key: label_key | null;
  readonly country_of_origin: string | null;
  readonly season_label_key: label_key | null;
  readonly shown_year: number | null;
  readonly release_status_label_key: label_key | null;
  readonly studio_names: readonly string[];
  readonly genre_names: readonly string[];
  readonly tags: media_entry_record['tags'];
  readonly anilist_page_url: string | null;
  readonly is_manga: boolean;
  readonly volumes: number | null;
  readonly duration_minutes: number | null;
  readonly description: string | null;
  readonly banner_url: string | null;
  readonly trailer: media_details_trailer | null;
}

/** A trailer that plays in our own player (D21). Trailers of other sites have none. */
export interface media_details_trailer {
  readonly trailer_id: string;
  readonly search_url: string | null;
}

function find_embedded_trailer(entry: media_entry_record, details_record: media_entry_details_record | null): media_details_trailer | null {
  const trailer = details_record?.trailer;
  return trailer?.site === TRAILER_SITE.youtube ? { trailer_id: trailer.trailer_id, search_url: build_trailer_search_url(entry.title, entry.format) } : null;
}

/** Each studio name once, in the order of the entry. */
function list_distinct_studio_names(studios: media_entry_record['studios']): readonly string[] {
  return [...new Set(studios.map((studio) => studio.name))];
}

/** The YouTube address of an entry: its trailer when it has one there, else the keyword search for it. */
export function find_youtube_url(entry: media_entry_record, details_record: media_entry_details_record | null): string | null {
  const trailer = find_embedded_trailer(entry, details_record);
  return trailer === null ? build_trailer_search_url(entry.title, entry.format) : build_trailer_watch_url(trailer.trailer_id);
}

/** The banner of the entry, else the thumbnail of its trailer. */
function find_banner_url(details_record: media_entry_details_record | null): string | null {
  return details_record?.banner_image ?? details_record?.trailer?.thumbnail ?? null;
}

export function create_media_details_model(
  subject: media_filter_subject,
  hidden_view: hidden_media_view,
  details_record: media_entry_details_record | null,
): media_details_model {
  const { entry } = subject;
  return {
    ...create_media_card_model(subject, hidden_view),
    popularity: entry.popularity,
    format_label_key: find_media_format_label_key(entry.format),
    country_of_origin: entry.country_of_origin,
    season_label_key: find_media_season_label_key(entry.season),
    shown_year: entry.season_year ?? entry.start_date.year ?? entry.end_date.year,
    release_status_label_key: find_media_release_status_label_key(entry.release_status),
    studio_names: list_distinct_studio_names(entry.studios),
    genre_names: entry.genres,
    tags: entry.tags,
    anilist_page_url: build_anilist_page_url(entry.type, entry.media_id),
    is_manga: entry.type === MEDIA_TYPE.manga,
    volumes: entry.volumes,
    duration_minutes: details_record?.duration ?? null,
    description: details_record?.description ?? null,
    banner_url: find_banner_url(details_record),
    trailer: find_embedded_trailer(entry, details_record),
  };
}

/** The list an entry belongs to, as the edit drawer names it. */
export function read_listed_media_type(details: media_details_model) {
  return details.is_manga ? MEDIA_TYPE.manga : MEDIA_TYPE.anime;
}
