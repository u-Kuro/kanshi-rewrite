import type { media_score_modes } from './media_score_modes';
import { FORMAT_TV, NOVEL_KIND_FORMAT } from './media_score_modes_constants';
import { SCORE_FLOOR } from './score_floor_constants';
import { calculate_adjusted_score } from './adjusted_score';
import { describe, expect, test } from 'vitest';

const POOL_MODES: media_score_modes = {
  weighted_score_mode: 80,
  popularity_mode_by_kind: { anime: 1000, manga: 4000, novel: 2000 },
  maximum_popularity_mode: 4000,
};
const BASE_SCORE = 10;
const HALVED_SCORE = 5; // BASE_SCORE * 0.5
const HALVED_TWICE_SCORE = 2.5; // BASE_SCORE * 0.5 * 0.5

describe('calculate_adjusted_score', () => {
  test.each([
    // jscpd:ignore-start - different meaning: each row is its own test case
    { label: 'an AniList weighted score at half the mode halves the score', media_format: FORMAT_TV, media_weighted_score: 40, media_popularity: null, score_in: BASE_SCORE, adjusted_out: HALVED_SCORE },
    { label: 'an AniList weighted score at the mode keeps the score', media_format: FORMAT_TV, media_weighted_score: 80, media_popularity: null, score_in: BASE_SCORE, adjusted_out: BASE_SCORE },
    { label: 'an AniList weighted score above the mode keeps the score', media_format: FORMAT_TV, media_weighted_score: 100, score_in: BASE_SCORE, media_popularity: null, adjusted_out: BASE_SCORE },
    { label: 'a popularity at half the threshold halves the score', media_format: FORMAT_TV, media_weighted_score: null, media_popularity: 500, score_in: BASE_SCORE, adjusted_out: HALVED_SCORE },
    { label: 'a popularity above the threshold keeps the score', media_format: FORMAT_TV, media_weighted_score: null, media_popularity: 2000, score_in: BASE_SCORE, adjusted_out: BASE_SCORE },
    { label: 'both weights apply one after the other', media_format: FORMAT_TV, media_weighted_score: 40, media_popularity: 500, score_in: BASE_SCORE, adjusted_out: HALVED_TWICE_SCORE },
    { label: 'a score of zero gives the floor', media_format: FORMAT_TV, media_weighted_score: 40, media_popularity: 500, score_in: 0, adjusted_out: SCORE_FLOOR },
    { label: 'neither a usable AniList weighted score nor a usable popularity gives the floor', media_format: FORMAT_TV, media_weighted_score: null, media_popularity: null, score_in: BASE_SCORE, adjusted_out: SCORE_FLOOR },
    { label: 'a format of no kind uses the largest popularity mode', media_format: null, media_weighted_score: null, media_popularity: 2000, score_in: BASE_SCORE, adjusted_out: HALVED_SCORE },
    { label: 'a novel uses the novel popularity mode', media_format: NOVEL_KIND_FORMAT, media_weighted_score: null, media_popularity: 1000, score_in: BASE_SCORE, adjusted_out: HALVED_SCORE },
    // jscpd:ignore-end
  ])('$label', ({ media_format, media_weighted_score, media_popularity, score_in, adjusted_out }) => {
    const media = { format: media_format, weighted_score: media_weighted_score, popularity: media_popularity };
    expect(calculate_adjusted_score(score_in, media, POOL_MODES)).toBe(adjusted_out);
  });

  test('a weighted score mode of zero skips the weighted score scaling', () => {
    const modes_without_weighted_score_mode: media_score_modes = { ...POOL_MODES, weighted_score_mode: 0 };
    const media = { format: FORMAT_TV, weighted_score: 40, popularity: 500 };
    expect(calculate_adjusted_score(BASE_SCORE, media, modes_without_weighted_score_mode)).toBe(HALVED_SCORE);
  });
});
