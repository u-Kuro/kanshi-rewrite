import type { media_entry_details_record } from '../../catalog';
import type { user_list_entry_record } from '../../user_list';
import { NO_MEDIA_DETAILS_FACTS, type media_entry_record } from '../../catalog';
import { FILTER_CHOICE_ANY, MEDIA_TYPE, MONTHS_PER_SEASON, type number_condition, type number_span, type set_condition } from '../../../kernel';
import { create_default_media_filters, create_off_number_condition, create_off_set_condition } from './media_filter_defaults';
import { FIRST_CALENDAR_MONTH } from './media_filter_constants';
import { create_media_filter_context } from './media_filter_context';
import { filter_media_subjects } from './media_filter_engine';
import type { media_detail_facts, media_filter_subject, media_model_scores } from './media_filter_subject';
import type { media_filter_record } from './media_filter_record';

export type range_mode = number_span['mode'];

export interface range_bounds {
  readonly lower_edge: number;
  readonly upper_edge: number;
}

/** The clock every media list filter test shares: April 2026 is the first month of the spring 2026 season (winter holds the first three months). */
export const REFERENCE_CLOCK_YEAR = 2026;
const REFERENCE_CLOCK_MONTH = FIRST_CALENDAR_MONTH + MONTHS_PER_SEASON;
export const REFERENCE_CONTEXT = create_media_filter_context({ year: REFERENCE_CLOCK_YEAR, month: REFERENCE_CLOCK_MONTH });

export const NO_TITLES = { romaji: null, english: null, native: null };
export const UNKNOWN_DATE = { year: null, month: null, day: null };
const BASE_ENTRY: media_entry_record = {
  media_id: 0,
  updated_at: 0,
  title: NO_TITLES,
  type: MEDIA_TYPE.anime,
  source: null,
  release_status: null,
  format: null,
  weighted_score: null,
  popularity: 0,
  favourites: 0,
  trending: 0,
  id_mal: null,
  is_licensed: null,
  country_of_origin: null,
  start_date: UNKNOWN_DATE,
  end_date: UNKNOWN_DATE,
  season: null,
  season_year: null,
  episodes: null,
  previous_aired_episode: null,
  chapters: null,
  volumes: null,
  genres: [],
  tags: [],
  studios: [],
  relations: [],
  cover_image: 'https://fixture.example/media_list_cover.jpg',
};

export function make_subject(
  entry_overrides: Partial<media_entry_record>,
  detail_facts: media_detail_facts | null = null,
  user_entry: user_list_entry_record | null = null,
  scores: media_model_scores | null = null,
): media_filter_subject {
  return { entry: { ...BASE_ENTRY, ...entry_overrides }, detail_facts, user_entry, scores };
}

export function year_only(known_year: { readonly year: number }): media_entry_record['start_date'] {
  return { ...UNKNOWN_DATE, year: known_year.year };
}

export function filters_with(changes: Partial<media_filter_record>): media_filter_record {
  return { ...create_default_media_filters(), ...changes };
}

export function set_choice(action: set_condition['action'], values: readonly string[], mode: set_condition['mode'] = FILTER_CHOICE_ANY): set_condition {
  return { ...create_off_set_condition(), values: [...values], mode, action };
}

export function range_choice(mode: range_mode, bounds: range_bounds, include_missing = false): number_condition {
  return { ...create_off_number_condition(), range: { ...bounds, mode, is_exclusive: false }, include_missing };
}

export function list_media_ids_passing(media_filters: media_filter_record, candidate_subjects: readonly media_filter_subject[]): readonly number[] {
  return list_media_ids_of(filter_media_subjects(media_filters, candidate_subjects, REFERENCE_CONTEXT));
}

export function list_media_ids_of(listed_subjects: readonly media_filter_subject[]): readonly number[] {
  return listed_subjects.map((subject) => subject.entry.media_id);
}

/** A studio of an entry, an animation studio, with the given name and main flag. */
export function make_studio(studio_name: string, is_main: boolean): media_entry_record['studios'][number] {
  return { name: studio_name, is_main, is_animation_studio: true };
}

const TEST_TAG_CATEGORY = 'Theme';

/** A tag of an entry with the given name and rank in percent. */
export function make_tag(tag_name: string, tag_rank: number): media_entry_record['tags'][number] {
  return { name: tag_name, rank: tag_rank, category: TEST_TAG_CATEGORY };
}

/** A detail record with no facts, except those given. */
export function make_details_record(media_id: number, record_overrides: Partial<media_entry_details_record> = {}): media_entry_details_record {
  return { media_id, ...NO_MEDIA_DETAILS_FACTS, ...record_overrides };
}

export const TYPED_ANIME_ID = 1;
export const TYPED_MANGA_ID = 2;

/** An anime with episodes and a duration, and a manga with chapters and volumes, every number equal to `count`. */
export function make_anime_and_manga(count: number): readonly media_filter_subject[] {
  return [
    make_subject({ media_id: TYPED_ANIME_ID, episodes: count }, { duration_minutes: count, has_trailer: false }),
    make_subject({ media_id: TYPED_MANGA_ID, type: MEDIA_TYPE.manga, chapters: count, volumes: count }),
  ];
}
