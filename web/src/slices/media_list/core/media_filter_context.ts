import * as valibot from 'valibot';
import { MONTHS_PER_SEASON, MONTHS_PER_YEAR, SEASONS_PER_YEAR, is_filter_condition_active, safe_integer_at_least } from '../../../kernel';
import { CUSTOM_DISLIKE_STRENGTH, type custom_dislike_record, type custom_dislike_strength } from '../../custom_dislikes';
import { FIRST_CALENDAR_MONTH, MINIMUM_CLOCK_YEAR } from './media_filter_constants';
import { create_default_media_filters } from './media_filter_defaults';
import { index_media_relations, type media_relation_index, type media_relation_sources } from './media_filter_relations';
import { media_filter_record_schema, type media_filter_record } from './media_filter_record';

/** The clock reading the caller passes in; the core never reads a clock. A calendar year and a month from 1 to 12. */
export const calendar_clock_reading_schema = valibot.strictObject({
  year: safe_integer_at_least(MINIMUM_CLOCK_YEAR),
  month: valibot.pipe(safe_integer_at_least(FIRST_CALENDAR_MONTH), valibot.maxValue(MONTHS_PER_YEAR)),
});

export type calendar_clock_reading = valibot.InferOutput<typeof calendar_clock_reading_schema>;

/**
 * What the filters need besides the filters and the subject. A season is counted in seasons since year 0, so two seasons compare as two numbers.
 * The dislike filters are built once here (D139): each active custom dislike becomes a filter record that holds only its condition, split by strength,
 * so the Shown List values of one subject cost one facet pass per dislike.
 */
export interface media_filter_context {
  readonly reference_season_index: number;
  readonly strong_dislike_filters: readonly media_filter_record[];
  readonly mild_dislike_filters: readonly media_filter_record[];
  readonly relation_index: media_relation_index;
}

const NO_CUSTOM_DISLIKES: readonly custom_dislike_record[] = [];
const NO_RELATION_SOURCES: media_relation_sources = { subjects: [], airing_rows: [], now_ms: 0 };

export function count_seasons_since_year_zero(calendar_year: number, season_position: number): number {
  return calendar_year * SEASONS_PER_YEAR + season_position;
}

function build_dislike_filter(dislike: custom_dislike_record): media_filter_record {
  return valibot.parse(media_filter_record_schema, { ...create_default_media_filters(), [dislike.field_name]: dislike.condition });
}

/** A dislike whose condition is off marks nothing, so it gets no filter (an off condition would pass every entry). */
function list_dislike_filters_of_strength(dislikes: readonly custom_dislike_record[], strength: custom_dislike_strength): readonly media_filter_record[] {
  return dislikes.filter((dislike) => dislike.strength === strength && is_filter_condition_active(dislike.condition)).map(build_dislike_filter);
}

export function create_media_filter_context(
  clock_reading: calendar_clock_reading,
  custom_dislikes: readonly custom_dislike_record[] = NO_CUSTOM_DISLIKES,
  relation_sources: media_relation_sources = NO_RELATION_SOURCES,
): media_filter_context {
  const checked_reading = valibot.parse(calendar_clock_reading_schema, clock_reading);
  const reference_season_position = Math.floor((checked_reading.month - FIRST_CALENDAR_MONTH) / MONTHS_PER_SEASON);
  return {
    reference_season_index: count_seasons_since_year_zero(checked_reading.year, reference_season_position),
    strong_dislike_filters: list_dislike_filters_of_strength(custom_dislikes, CUSTOM_DISLIKE_STRENGTH.strong),
    mild_dislike_filters: list_dislike_filters_of_strength(custom_dislikes, CUSTOM_DISLIKE_STRENGTH.mild),
    relation_index: index_media_relations(relation_sources),
  };
}
