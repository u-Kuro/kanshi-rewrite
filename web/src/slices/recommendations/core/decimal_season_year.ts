import { MONTHS_PER_YEAR, MEDIA_SEASONS_IN_YEAR_ORDER, MONTHS_PER_SEASON } from '../../../kernel';
import {
  FIRST_DAY_OF_MONTH,
  MIDDLE_OF_YEAR,
} from './decimal_season_year_constants';
import type { feature_media } from './feature_media';

/** The year of a title: the season year, else the start year; no year, 0 or less means unknown. */
function whole_year_of(media: feature_media): number | undefined {
  const year = media.season_year ?? media.start_year;
  if (year === null || year <= 0) {
    return undefined;
  }
  return Math.trunc(year);
}

function start_month_index_of(media: feature_media): number | undefined {
  const month = media.start_month;
  if (month === null || month < FIRST_DAY_OF_MONTH || month > MONTHS_PER_YEAR) {
    return undefined;
  }
  return Math.trunc(month) - FIRST_DAY_OF_MONTH;
}

function season_month_index_of(media: feature_media): number | undefined {
  if (media.season === null) {
    return undefined;
  }
  const season_position = MEDIA_SEASONS_IN_YEAR_ORDER.indexOf(media.season.trim().toUpperCase());
  return season_position < 0 ? undefined : season_position * MONTHS_PER_SEASON;
}

/** A missing or zero day counts as the first of the month; a day past the end of the month rolls into the next month, like Date does. */
function day_of_month_of(media: feature_media): number {
  return Math.trunc(media.start_day ?? FIRST_DAY_OF_MONTH) || FIRST_DAY_OF_MONTH;
}

/** The start of the title as a UTC time: the start month and day, else the first day of the season; undefined when neither is known. */
function start_time_of(media: feature_media, year: number): number | undefined {
  const start_month_index = start_month_index_of(media);
  if (start_month_index !== undefined) {
    return Date.UTC(year, start_month_index, day_of_month_of(media));
  }
  const season_month_index = season_month_index_of(media);
  return season_month_index === undefined ? undefined : Date.UTC(year, season_month_index, FIRST_DAY_OF_MONTH);
}

/**
 * Port of the old seasonYearOf (D91): the year of a title plus the share of that year that has passed at its start. Unknown year gives NaN.
 * UTC times make every day the same length, so the share equals the old whole-days ratio and daylight saving time cannot matter.
 */
export function decimal_season_year_of(media: feature_media): number {
  const year = whole_year_of(media);
  if (year === undefined) {
    return Number.NaN;
  }
  const start_time = start_time_of(media, year);
  if (start_time === undefined) {
    return year + MIDDLE_OF_YEAR;
  }
  const year_start_time = Date.UTC(year, 0, FIRST_DAY_OF_MONTH);
  const next_year_start_time = Date.UTC(year + 1, 0, FIRST_DAY_OF_MONTH);
  return year + (start_time - year_start_time) / (next_year_start_time - year_start_time);
}
