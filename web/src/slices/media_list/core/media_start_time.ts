import { MEDIA_SEASONS_IN_YEAR_ORDER, MONTHS_PER_SEASON } from '../../../kernel';
import type { media_entry_record } from '../../catalog';
import { FIRST_CALENDAR_MONTH } from './media_filter_constants';
import { FIRST_CALENDAR_DAY } from './media_start_time_constants';

export type media_start_fields = Pick<media_entry_record, 'start_date' | 'season' | 'season_year'>;

/** The month, counted from 0 as Date.UTC wants it, of a start with no known month: the first month of its season, else January. */
function fallback_month_index(season: media_start_fields['season']): number {
  const season_position = MEDIA_SEASONS_IN_YEAR_ORDER.findIndex((listed_season) => listed_season === season);
  return Math.max(season_position, 0) * MONTHS_PER_SEASON;
}

/** When the media started, in UTC milliseconds, from as much of the date as AniList knows; null without any year. A day past the end of its month rolls on. */
export function start_time_of({ start_date, season, season_year }: media_start_fields): number | null {
  const start_year = start_date.year ?? season_year;
  if (start_year === null) {
    return null;
  }
  if (start_date.month === null) {
    return Date.UTC(start_year, fallback_month_index(season), FIRST_CALENDAR_DAY);
  }
  return Date.UTC(start_year, start_date.month - FIRST_CALENDAR_MONTH, start_date.day ?? FIRST_CALENDAR_DAY);
}
