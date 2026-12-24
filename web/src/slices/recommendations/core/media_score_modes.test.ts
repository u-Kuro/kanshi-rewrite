import { collect_media_score_modes, format_popularity_kind, popularity_threshold_for_format, positive_finite_or_null } from './media_score_modes';
import type { media_score_modes, score_modes_source } from './media_score_modes';
import { describe, expect, test } from 'vitest';

const MIXED_POOL: score_modes_source[] = [
  { format: 'TV', weighted_score: 80, popularity: 1000 },
  { format: 'MOVIE', weighted_score: 60, popularity: 3000 },
  { format: 'MANGA', weighted_score: 70, popularity: 200 },
  { format: 'NOVEL', weighted_score: 0, popularity: 400 },
  { format: null, weighted_score: 90, popularity: 5000 },
  { format: 'ONE_SHOT', weighted_score: null, popularity: 600 },
  { format: 'MUSIC', weighted_score: 50, popularity: 50 },
  { format: 'TV', weighted_score: 70, popularity: 0 },
  { format: 'OVA', weighted_score: Number.NaN, popularity: 2000 },
];
const NOTHING_COUNTED: media_score_modes = {
  weighted_score_mode: 0,
  popularity_mode_by_kind: { anime: 0, manga: 0, novel: 0 },
  maximum_popularity_mode: 0,
};
const KNOWN_MODES = {
  popularity_mode_by_kind: { anime: 2000, manga: 400, novel: 300 },
  maximum_popularity_mode: 5000,
};

describe('collect_media_score_modes', () => {
  test('counts only scores and popularities above zero, each kind apart', () => {
    // scores 80, 60, 70, 90, 50, 70 -> 420 / 6 = 70; anime 1000, 3000, 2000 -> 2000; manga 200, 600 -> 400; novel 400.
    expect(collect_media_score_modes(MIXED_POOL)).toEqual({
      weighted_score_mode: 70,
      popularity_mode_by_kind: { anime: 2000, manga: 400, novel: 400 },
      maximum_popularity_mode: 2000,
    });
  });

  test('takes the maximum over every kind, not only the anime one', () => {
    const only_manga: score_modes_source[] = [{ format: 'MANGA', weighted_score: 55, popularity: 700 }];
    expect(collect_media_score_modes(only_manga)).toEqual({
      weighted_score_mode: 55,
      popularity_mode_by_kind: { anime: 0, manga: 700, novel: 0 },
      maximum_popularity_mode: 700,
    });
  });

  test('gives zero everywhere for an empty pool', () => {
    expect(collect_media_score_modes([])).toEqual(NOTHING_COUNTED);
  });
});

describe('format_popularity_kind', () => {
  test.each([
    { format: 'TV', expected: 'anime' },
    { format: 'MOVIE', expected: 'anime' },
    { format: 'ONA', expected: 'anime' },
    { format: 'SPECIAL', expected: 'anime' },
    { format: 'TV_SHORT', expected: 'anime' },
    { format: 'OVA', expected: 'anime' },
    { format: 'MANGA', expected: 'manga' },
    { format: 'ONE_SHOT', expected: 'manga' },
    { format: 'NOVEL', expected: 'novel' },
    { format: 'MUSIC', expected: null },
    { format: 'tv', expected: null },
    { format: null, expected: null },
  ])('$format is $expected', ({ format: format_text, expected: expected_kind }) => {
    expect(format_popularity_kind(format_text)).toBe(expected_kind);
  });
});

describe('popularity_threshold_for_format', () => {
  test.each([
    { format: 'MUSIC', expected: 5000 },
    { format: 'TV', expected: 2000 },
    { format: 'ONE_SHOT', expected: 400 },
    { format: 'NOVEL', expected: 300 },
    { format: null, expected: 5000 },
  ])('$format gives $expected', ({ format: format_name, expected: expected_threshold }) => {
    expect(popularity_threshold_for_format(format_name, KNOWN_MODES)).toBe(expected_threshold);
  });
});

describe('positive_finite_or_null', () => {
  test.each([
    { candidate: 5, expected: 5 },
    { candidate: 0, expected: null },
    { candidate: -1, expected: null },
    { candidate: Number.NaN, expected: null },
    { candidate: Number.POSITIVE_INFINITY, expected: null },
    { candidate: null, expected: null },
  ])('$candidate gives $expected', ({ candidate, expected }) => {
    expect(positive_finite_or_null(candidate)).toEqual(expected);
  });
});
