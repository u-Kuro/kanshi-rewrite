import { describe, expect, it } from 'vitest';
import { decimal_season_year_of } from './decimal_season_year';
import {
  FALL_SEASON_NAME,
  MIDDLE_OF_YEAR,
  SPRING_SEASON_NAME,
  SUMMER_SEASON_NAME,
  WINTER_SEASON_NAME,
} from './decimal_season_year_constants';
import type { feature_media } from './feature_media';
import { media_with } from './feature_row_test_support';

const COMMON_YEAR = 2001;
const COMMON_YEAR_DAYS = 365;
const JULY_FIRST_DAY_INDEX = 181;
const FALL_FIRST_DAY_INDEX = 273;
const JULY_NUMBER = 7;
const INVALID_MONTH = 13;
const LATER_DAY = 16;
const LATER_DAY_INDEX = 196;
const LEAP_YEAR = 2000;
const LEAP_YEAR_DAYS = 366;
const FEBRUARY_NUMBER = 2;
const FEBRUARY_FIRST_DAY_INDEX = 31;
const DIGITS_CHECKED = 9;
const OTHER_YEAR = 1998;
const UNKNOWN_SEASON_NAME = SPRING_SEASON_NAME.slice(1);
const NOTHING_KNOWN = { season: null, season_year: null, start_year: null, start_month: null, start_day: null } as const;

type dated_fields = Partial<feature_media>;
type common_year_case = { readonly name: string; readonly fields: dated_fields; readonly day_index: number };
type middle_of_year_case = { readonly name: string; readonly fields: dated_fields; readonly year: number };

function decimal_year_of(fields: dated_fields): number {
  return decimal_season_year_of(media_with({ ...NOTHING_KNOWN, ...fields }));
}

const COMMON_YEAR_CASES: readonly common_year_case[] = [
  { name: 'the first of a start month', fields: { start_month: JULY_NUMBER }, day_index: JULY_FIRST_DAY_INDEX },
  { name: 'a later start day', fields: { start_month: JULY_NUMBER, start_day: LATER_DAY }, day_index: LATER_DAY_INDEX },
  { name: 'the first day of winter', fields: { season: WINTER_SEASON_NAME }, day_index: 0 },
  { name: 'the first day of summer', fields: { season: SUMMER_SEASON_NAME }, day_index: JULY_FIRST_DAY_INDEX },
  { name: 'the first day of fall in lower case', fields: { season: FALL_SEASON_NAME.toLowerCase() }, day_index: FALL_FIRST_DAY_INDEX },
  { name: 'a start month over the season', fields: { start_month: JULY_NUMBER, season: FALL_SEASON_NAME }, day_index: JULY_FIRST_DAY_INDEX },
  { name: 'the season when the month is out of range', fields: { start_month: INVALID_MONTH, season: FALL_SEASON_NAME }, day_index: FALL_FIRST_DAY_INDEX },
];

const MIDDLE_OF_YEAR_CASES: readonly middle_of_year_case[] = [
  { name: 'a year only', fields: { season_year: COMMON_YEAR }, year: COMMON_YEAR },
  { name: 'an unknown season name', fields: { season_year: COMMON_YEAR, season: UNKNOWN_SEASON_NAME }, year: COMMON_YEAR },
  { name: 'the season year over the start year', fields: { season_year: COMMON_YEAR, start_year: OTHER_YEAR }, year: COMMON_YEAR },
  { name: 'the start year without a season year', fields: { start_year: OTHER_YEAR }, year: OTHER_YEAR },
];

const UNKNOWN_YEAR_FIELDS: readonly dated_fields[] = [{}, { season_year: 0, start_year: OTHER_YEAR }, { season_year: -OTHER_YEAR }];

describe('decimal_season_year_of', () => {
  it.each(COMMON_YEAR_CASES)('in a common year it uses $name', ({ fields, day_index }) => {
    expect(decimal_year_of({ ...fields, season_year: COMMON_YEAR })).toBeCloseTo(COMMON_YEAR + day_index / COMMON_YEAR_DAYS, DIGITS_CHECKED);
  });

  it('divides by the length of a leap year', () => {
    const leap_february = decimal_year_of({ season_year: LEAP_YEAR, start_month: FEBRUARY_NUMBER });
    expect(leap_february).toBeCloseTo(LEAP_YEAR + FEBRUARY_FIRST_DAY_INDEX / LEAP_YEAR_DAYS, DIGITS_CHECKED);
  });

  it.each(MIDDLE_OF_YEAR_CASES)('is the middle of the year for $name', ({ fields, year }) => {
    expect(decimal_year_of(fields)).toBe(year + MIDDLE_OF_YEAR);
  });

  it.each(UNKNOWN_YEAR_FIELDS)('is NaN when the year is unknown (case %#)', (fields) => {
    expect(decimal_year_of(fields)).toBeNaN();
  });
});
