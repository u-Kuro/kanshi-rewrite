import { describe, expect, test } from 'vitest';
import type { feature_media } from './feature_media';
import { number_at } from './number_access';
import { media_with } from './feature_row_test_support';
import { RECOMMENDATION_LEVELS } from './recommendation_levels';
import { SCORE_FLOOR } from './score_floor_constants';
import type { recommendation_build } from './build_recommendations';
import type { general_stage } from './general_fallback';
import { build_general_recommendations, calculate_general_score } from './general_fallback';
import { GENERAL_STAGE_RESCALE, GENERAL_STAGE_SCORES } from './general_fallback_constants';

const FIRST_GENERAL_MEDIA_ID = 7401;
const LOW_WEIGHTED_SCORE = 60;
const HIGH_WEIGHTED_SCORE = 80;
const SHARED_POPULARITY = 1000;
const SHARED_FAVOURITES = 2000;
const POOL_WEIGHTED_SCORE = 70;
const RESCALED_LOWEST = 10;
const RESCALED_HIGHEST = 90;
const FULL_RANGE_MIDDLE = 50;
const HALF_OF_POOL = 0.5;
const PRECISION_DIGITS = 9;

type progress_event = { readonly stage: general_stage; readonly fraction: number };
type general_run = { readonly build: recommendation_build; readonly events: readonly progress_event[] };

function general_pool_of(weighted_scores: readonly number[]): feature_media[] {
  return weighted_scores.map((weighted_score, position) =>
    media_with({ media_id: FIRST_GENERAL_MEDIA_ID + position, weighted_score, popularity: SHARED_POPULARITY, favourites: SHARED_FAVOURITES }),
  );
}

function run_general(pool: readonly feature_media[]): general_run {
  const events: progress_event[] = [];
  const build = build_general_recommendations(
    { pool, user_media: [], user_scores: [] },
    {
      on_progress: (stage, fraction) => {
        events.push({ stage, fraction });
      },
    },
  );
  return { build, events };
}

const TWO_TITLE_RUN = run_general(general_pool_of([LOW_WEIGHTED_SCORE, HIGH_WEIGHTED_SCORE]));
const ONE_TITLE_RUN = run_general(general_pool_of([LOW_WEIGHTED_SCORE]));
const EMPTY_POOL_RUN = run_general([]);
const FINISHING_EVENTS: readonly progress_event[] = [
  { stage: GENERAL_STAGE_SCORES, fraction: 1 },
  { stage: GENERAL_STAGE_RESCALE, fraction: 1 },
];

type score_field = 'predicted_score' | 'adjusted_score';

function scores_of(run: general_run, field: score_field): number[] {
  return run.build.records.map((record) => record[field]);
}

function expect_ends_of(run: general_run, field: score_field, bottom: number, top: number): void {
  const field_scores = scores_of(run, field);
  expect(number_at(field_scores, 0)).toBeCloseTo(bottom, PRECISION_DIGITS);
  expect(number_at(field_scores, 1)).toBeCloseTo(top, PRECISION_DIGITS);
}

describe('calculate_general_score', () => {
  test.each([
    { label: 'favourites below the popularity scale the AniList weighted score by their share', mean: 80, favourites_count: 500, popularity_count: 1000, general_score: 40 },
    { label: 'favourites above the popularity keep the AniList weighted score', mean: 60, favourites_count: 5000, popularity_count: 2000, general_score: 60 },
    { label: 'a quarter share gives a quarter of the AniList weighted score', mean: 40, favourites_count: 250, popularity_count: 1000, general_score: 10 },
    { label: 'a missing AniList weighted score gives the floor', mean: null, favourites_count: 300, popularity_count: 700, general_score: SCORE_FLOOR },
    { label: 'no favourites give the floor', mean: 90, favourites_count: 0, popularity_count: 1100, general_score: SCORE_FLOOR },
    { label: 'a missing popularity gives the floor', mean: 70, favourites_count: 400, popularity_count: null, general_score: SCORE_FLOOR },
    { label: 'an AniList weighted score of zero gives the floor', mean: 0, favourites_count: 900, popularity_count: 1300, general_score: SCORE_FLOOR },
  ])('', ({ mean, favourites_count, popularity_count, general_score }) => {
    expect(calculate_general_score({ weighted_score: mean, favourites: favourites_count, popularity: popularity_count })).toBe(general_score);
  });
});

describe('build_general_recommendations', () => {
  test('maps both scores of two titles onto the range a deviation around the mean of the pool AniList weighted scores', () => {
    expect_ends_of(TWO_TITLE_RUN, 'predicted_score', RESCALED_LOWEST, RESCALED_HIGHEST);
    expect_ends_of(TWO_TITLE_RUN, 'adjusted_score', RESCALED_LOWEST, RESCALED_HIGHEST);
  });

  test('rates the title above the mean of all scores and leaves the other not recommended', () => {
    const levels = TWO_TITLE_RUN.build.records.map((record) => record.recommendation_level);
    expect(levels).toEqual([RECOMMENDATION_LEVELS.not_recommended, RECOMMENDATION_LEVELS.above_all_media_mean]);
  });

  test('has no training error and no pool contents, and reports the mean of the pool AniList weighted scores', () => {
    expect(TWO_TITLE_RUN.build.summary.recommendation_error).toBeNull();
    expect(TWO_TITLE_RUN.build.summary.weighted_score_mode).toBeCloseTo(POOL_WEIGHTED_SCORE, PRECISION_DIGITS);
    expect(TWO_TITLE_RUN.build.pool_contents).toEqual([]);
    expect(TWO_TITLE_RUN.build.rankings).toEqual([]);
  });

  test('puts a pool of one title in the middle of the full range', () => {
    expect(number_at(scores_of(ONE_TITLE_RUN, 'predicted_score'), 0)).toBeCloseTo(FULL_RANGE_MIDDLE, PRECISION_DIGITS);
    expect(number_at(scores_of(ONE_TITLE_RUN, 'adjusted_score'), 0)).toBeCloseTo(FULL_RANGE_MIDDLE, PRECISION_DIGITS);
  });

  test('reports the share of titles scored before each title, then both stages done', () => {
    const started: readonly progress_event[] = [
      { stage: GENERAL_STAGE_SCORES, fraction: 0 },
      { stage: GENERAL_STAGE_SCORES, fraction: HALF_OF_POOL },
    ];
    expect(TWO_TITLE_RUN.events).toEqual([...started, ...FINISHING_EVENTS]);
  });

  test('an empty pool gives no records and only the finishing reports', () => {
    expect(EMPTY_POOL_RUN.build.records).toEqual([]);
    expect(EMPTY_POOL_RUN.events).toEqual(FINISHING_EVENTS);
    expect(EMPTY_POOL_RUN.build.summary.weighted_score_mode).toBe(0);
  });
});
