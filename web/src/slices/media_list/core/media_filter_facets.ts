import { type number_condition, type set_condition, type switch_condition } from '../../../kernel';
import type { media_entry_record } from '../../catalog';
import { UNSCORED_USER_SCORE, USER_STATUS_NOT_ON_LIST } from './media_filter_constants';
import { list_credited_studio_names, list_main_studio_names, list_tag_names } from './media_entry_names';
import type { media_filter_context } from './media_filter_context';
import { list_relative_seasons } from './media_filter_relative_season';
import { has_anime_adaptation, has_unseen_prequel, has_unseen_progress, is_next_sequel } from './media_filter_relations';
import type { media_filter_record } from './media_filter_record';
import { adjusted_score_of, predicted_score_of, type media_filter_subject } from './media_filter_subject';

interface set_facet_input {
  readonly subject: media_filter_subject;
  readonly filters: media_filter_record;
  readonly context: media_filter_context;
}

interface set_facet {
  readonly condition_of: (filters: media_filter_record) => set_condition;
  readonly values_of: (input: set_facet_input) => readonly string[] | null;
}

interface number_facet {
  readonly condition_of: (filters: media_filter_record) => number_condition;
  readonly number_of: (subject: media_filter_subject) => number | null;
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

function entry_facet(condition_of: set_facet['condition_of'], list_values: (entry: media_entry_record) => readonly string[] | null): set_facet {
  return { condition_of, values_of: ({ subject }) => list_values(subject.entry) };
}

function single_value_facet(condition_of: set_facet['condition_of'], value_of: (entry: media_entry_record) => string | null): set_facet {
  return entry_facet(condition_of, (entry) => single_entry_value_or_null(value_of(entry)));
}

/** Set facets. Most read the hot record; the relative seasons the context clock (P7d3) and the user status the user's list entry (P7d5a). */
export const SET_FACETS: readonly set_facet[] = [
  { condition_of: (filters) => filters.type, values_of: ({ subject }) => [subject.entry.type] },
  single_value_facet((filters) => filters.format, (entry) => entry.format),
  single_value_facet((filters) => filters.release_status, (entry) => entry.release_status),
  single_value_facet((filters) => filters.country_of_origin, (entry) => entry.country_of_origin),
  single_value_facet((filters) => filters.season, (entry) => entry.season),
  single_value_facet((filters) => filters.source, (entry) => entry.source),
  entry_facet((filters) => filters.genres, (entry) => entry.genres),
  entry_facet((filters) => filters.tags, list_tag_names),
  entry_facet((filters) => filters.main_studios, list_main_studio_names),
  entry_facet((filters) => filters.credited_studios, list_credited_studio_names),
  { condition_of: (filters) => filters.relative_seasons, values_of: ({ subject, context }) => list_relative_seasons(subject.entry, context) },
  { condition_of: (filters) => filters.user_status, values_of: ({ subject }) => [subject.user_entry?.list_status ?? USER_STATUS_NOT_ON_LIST] },
];

/** Number facets. The duration comes from the detail facts and the user score from the user's list entry. */
export const NUMBER_FACETS: readonly number_facet[] = [
  { condition_of: (filters) => filters.episodes, number_of: (subject) => subject.entry.episodes },
  { condition_of: (filters) => filters.chapters, number_of: (subject) => subject.entry.chapters },
  { condition_of: (filters) => filters.volumes, number_of: (subject) => subject.entry.volumes },
  { condition_of: (filters) => filters.duration, number_of: (subject) => subject.detail_facts?.duration_minutes ?? null },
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
