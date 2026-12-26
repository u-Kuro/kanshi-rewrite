import { MEDIA_TYPE, type number_condition, type switch_condition } from '../../../kernel';
import type { media_entry_record } from '../../catalog';
import { UNSCORED_USER_SCORE, USER_STATUS_NOT_ON_LIST } from './media_filter_constants';
import { list_credited_studio_names, list_main_studio_names, list_tag_names } from './media_entry_names';
import type { media_filter_context } from './media_filter_context';
import { list_relative_seasons } from './media_filter_relative_season';
import { has_anime_adaptation, has_unseen_prequel, has_unseen_progress, is_next_sequel } from './media_filter_relations';
import type { media_filter_record } from './media_filter_record';
import { adjusted_score_of, predicted_score_of, type media_filter_subject } from './media_filter_subject';

export interface set_facet_input {
  readonly subject: media_filter_subject;
  readonly context: media_filter_context;
}

type set_values_reader = (input: set_facet_input) => readonly string[] | null;

interface number_facet {
  readonly condition_of: (filters: media_filter_record) => number_condition;
  readonly number_of: (subject: media_filter_subject) => number | null;
  /** The media type that cannot have this number. The media filters let its titles pass the condition. */
  readonly never_on?: media_entry_record['type'];
}

interface switch_facet {
  readonly condition_of: (filters: media_filter_record) => switch_condition;
  readonly flag_of: (subject: media_filter_subject, context: media_filter_context) => boolean | null;
}

function single_entry_value_or_null(entry_value: string | null): readonly string[] | null {
  return entry_value === null ? null : [entry_value];
}

/** The user's score for the Score filter. A media that is not on the list and an entry without a score (0) both read as unknown (null). */
function read_scored_user_score_or_null(subject: media_filter_subject): number | null {
  const user_entry = subject.user_entry;
  return user_entry === null || user_entry.score === UNSCORED_USER_SCORE ? null : user_entry.score;
}

function entry_reader(list_values: (entry: media_entry_record) => readonly string[] | null): set_values_reader {
  return ({ subject }) => list_values(subject.entry);
}

function single_value_reader(value_of: (entry: media_entry_record) => string | null): set_values_reader {
  return entry_reader((entry) => single_entry_value_or_null(value_of(entry)));
}

/** What each set facet reads, by filter field. Most read the hot record; the relative seasons the context clock (P7d3) and the user status the user's list entry (P7d5a). */
export const SET_FACET_VALUE_READERS = {
  type: ({ subject }) => [subject.entry.type],
  format: single_value_reader((entry) => entry.format),
  release_status: single_value_reader((entry) => entry.release_status),
  country_of_origin: single_value_reader((entry) => entry.country_of_origin),
  season: single_value_reader((entry) => entry.season),
  source: single_value_reader((entry) => entry.source),
  genres: entry_reader((entry) => entry.genres),
  tags: entry_reader(list_tag_names),
  main_studios: entry_reader(list_main_studio_names),
  credited_studios: entry_reader(list_credited_studio_names),
  relative_seasons: ({ subject, context }) => list_relative_seasons(subject.entry, context),
  user_status: ({ subject }) => [subject.user_entry?.list_status ?? USER_STATUS_NOT_ON_LIST],
} satisfies Partial<Record<keyof media_filter_record, set_values_reader>>;

export type set_facet_field_name = keyof typeof SET_FACET_VALUE_READERS;

export const SET_FACET_FIELD_NAMES = Object.keys(SET_FACET_VALUE_READERS) as readonly set_facet_field_name[];

function never_on_type(never_on: media_entry_record['type'], facets: readonly number_facet[]): readonly number_facet[] {
  return facets.map((facet) => ({ ...facet, never_on }));
}

/** Number facets. The duration comes from the detail facts and the user score from the user's list entry. */
export const NUMBER_FACETS: readonly number_facet[] = [
  ...never_on_type(MEDIA_TYPE.manga, [
    { condition_of: (filters) => filters.episodes, number_of: (subject) => subject.entry.episodes },
    { condition_of: (filters) => filters.duration, number_of: (subject) => subject.detail_facts?.duration_minutes ?? null },
  ]),
  ...never_on_type(MEDIA_TYPE.anime, [
    { condition_of: (filters) => filters.chapters, number_of: (subject) => subject.entry.chapters },
    { condition_of: (filters) => filters.volumes, number_of: (subject) => subject.entry.volumes },
  ]),
  { condition_of: (filters) => filters.score, number_of: predicted_score_of },
  { condition_of: (filters) => filters.adjusted_score, number_of: adjusted_score_of },
  { condition_of: (filters) => filters.weighted_score, number_of: (subject) => subject.entry.weighted_score },
  { condition_of: (filters) => filters.popularity, number_of: (subject) => subject.entry.popularity },
  { condition_of: (filters) => filters.trending, number_of: (subject) => subject.entry.trending },
  { condition_of: (filters) => filters.favourites, number_of: (subject) => subject.entry.favourites },
  { condition_of: (filters) => filters.season_year, number_of: (subject) => subject.entry.season_year },
  { condition_of: (filters) => filters.start_year, number_of: (subject) => subject.entry.start_date.year },
  { condition_of: (filters) => filters.end_year, number_of: (subject) => subject.entry.end_date.year },
  { condition_of: (filters) => filters.genre_count, number_of: (subject) => subject.entry.genres.length },
  { condition_of: (filters) => filters.tag_count, number_of: (subject) => subject.entry.tags.length },
  { condition_of: (filters) => filters.user_score, number_of: read_scored_user_score_or_null },
];

/** Switch facets. Detail facts that were not loaded read as unknown, which only the any state passes. */
export const SWITCH_FACETS: readonly switch_facet[] = [
  { condition_of: (filters) => filters.licensed, flag_of: (subject) => subject.entry.is_licensed },
  { condition_of: (filters) => filters.has_trailer, flag_of: (subject) => subject.detail_facts?.has_trailer ?? null },
  { condition_of: (filters) => filters.unseen_prequel, flag_of: has_unseen_prequel },
  { condition_of: (filters) => filters.next_sequel, flag_of: is_next_sequel },
  { condition_of: (filters) => filters.anime_adapted, flag_of: has_anime_adaptation },
  { condition_of: (filters) => filters.unseen_progress, flag_of: has_unseen_progress },
];
