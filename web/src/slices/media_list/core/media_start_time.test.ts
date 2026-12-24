import { describe, expect, test } from 'vitest';
import { MEDIA_SEASON } from '../../../kernel';
import { UNKNOWN_DATE, year_only } from './media_filter_subject_test_support';
import { start_time_of, type media_start_fields } from './media_start_time';

const KNOWN_YEAR = 2024;
const YEAR_BEFORE = 2023;
const MAY = 5;
const DAY_IN_MAY = 17;
const DECEMBER = 12;
const DAY_IN_DECEMBER = 10;
const FEBRUARY = 2;
const DAY_PAST_FEBRUARY = 30;
const FIRST_OF_KNOWN_YEAR = '2024-01-01';

const KNOWN_YEAR_ONLY = year_only({ year: KNOWN_YEAR });

function start_of(start_date: media_start_fields['start_date'], season: media_start_fields['season'] = null, season_year: number | null = null): number | null {
  return start_time_of({ start_date, season, season_year });
}

describe('the start time of a media', () => {
  test('is unknown without any year', () => {
    expect([start_of(UNKNOWN_DATE), start_of({ ...UNKNOWN_DATE, month: MAY }, MEDIA_SEASON.spring)]).toEqual([null, null]);
  });

  test.each([
    ['a full date', start_of({ year: KNOWN_YEAR, month: MAY, day: DAY_IN_MAY }), '2024-05-17'],
    ['a year and a month', start_of({ ...KNOWN_YEAR_ONLY, month: MAY }, MEDIA_SEASON.fall), '2024-05-01'],
    ['a season alone', start_of(UNKNOWN_DATE, MEDIA_SEASON.summer, KNOWN_YEAR), '2024-07-01'],
    ['a year and a season', start_of(KNOWN_YEAR_ONLY, MEDIA_SEASON.fall), '2024-10-01'],
    ['a year alone', start_of(KNOWN_YEAR_ONLY), FIRST_OF_KNOWN_YEAR],
    ['a season year alone', start_of(UNKNOWN_DATE, null, KNOWN_YEAR), FIRST_OF_KNOWN_YEAR],
    ['a date before its season year', start_of({ year: YEAR_BEFORE, month: DECEMBER, day: DAY_IN_DECEMBER }, MEDIA_SEASON.winter, KNOWN_YEAR), '2023-12-10'],
    ['a day past the end of its month', start_of({ year: YEAR_BEFORE, month: FEBRUARY, day: DAY_PAST_FEBRUARY }), '2023-03-02'],
  ])('reads %s', (case_name, start_time, expected_date) => {
    expect(start_time, case_name).toBe(Date.parse(expected_date));
  });
});
