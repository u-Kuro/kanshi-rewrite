import { MINIMUM_ROWS_PER_SIDE } from './training_rows_constants';
import { describe, expect, test } from 'vitest';
import {
  deduplicate_related_scored_entries,
  minimum_training_rows,
  select_training_rows,
  type relation_edge,
  type training_candidate,
  type training_entry,
} from './training_rows';

const FIRST_ID = 11;
const SECOND_ID = 12;
const THIRD_ID = 13;
const FOURTH_ID = 14;
const SCORE_HIGH = 90;
const SCORE_MIDDLE = 80;
const SCORE_LOW = 70;
const POPULARITY_HIGH = 500;
const POPULARITY_LOW = 10;
const NO_SCORE = 0;
const NEED_ONE = 1;
const NEED_TWO = 2;
const NEED_THREE = 3;
const THIRD_ROW_INDEX = 2;
const FOURTH_ROW_INDEX = 3;
const NO_POPULARITY = null;
const NO_EDGES: readonly relation_edge[] = [];
const PRODUCTION_CHILD_WEIGHT = 1.5509219728169646e-5;
const PRODUCTION_SUBSAMPLE = 0.8734767999652577;
const HEAVY_CHILD_WEIGHT = 2.5;
const HALF_SAMPLE = 0.5;
const ZERO_SAMPLE = 0;
const LIGHT_CHILD_WEIGHT = 1;
const ROWS_FOR_PRODUCTION = 3;
const ROWS_FOR_HEAVY_WEIGHT = 6;
const ROWS_FOR_LIGHT_WEIGHT = 2;
const ROWS_FOR_HALF_SAMPLE = 4;

function entry_of(
  media_id: number | null,
  score: number,
  extras: Partial<Pick<training_entry, 'popularity' | 'relation_edges'>> = {},
): training_entry {
  return { media_id, score, popularity: NO_POPULARITY, relation_edges: NO_EDGES, ...extras };
}

function entries_with_scores(scores: readonly number[]): training_entry[] {
  return scores.map((score, position) => entry_of(FIRST_ID + position, score));
}

function entry_linked_to(media_id: number, score: number, related_media_id: number | null, relation_type: string): training_entry {
  return entry_of(media_id, score, { relation_edges: [{ relation_type, related_media_id }] });
}

function candidates_of(entries: readonly training_entry[]): training_candidate[] {
  return entries.map((entry, row_index) => ({ ...entry, media_id: entry.media_id ?? 0, row_index }));
}

function deduplicated_rows(entries: readonly training_entry[]): number[] {
  return deduplicate_related_scored_entries(candidates_of(entries));
}

describe('minimum_training_rows', () => {
  test.each([
    { label: 'production options', min_child_weight: PRODUCTION_CHILD_WEIGHT, subsample: PRODUCTION_SUBSAMPLE, expected: ROWS_FOR_PRODUCTION },
    { label: 'a child weight above one rounds up', min_child_weight: HEAVY_CHILD_WEIGHT, subsample: 1, expected: ROWS_FOR_HEAVY_WEIGHT },
    { label: 'a sample rate of zero keeps every row', min_child_weight: LIGHT_CHILD_WEIGHT, subsample: ZERO_SAMPLE, expected: ROWS_FOR_LIGHT_WEIGHT },
    { label: 'half sample doubles the need', min_child_weight: LIGHT_CHILD_WEIGHT, subsample: HALF_SAMPLE, expected: ROWS_FOR_HALF_SAMPLE },
  ])('$label', ({ min_child_weight, subsample, expected }) => {
    expect(minimum_training_rows({ min_child_weight, subsample })).toBe(expected);
  });
});

describe('select_training_rows', () => {
  test.each([
    {
      label: 'fewer scored rows than the minimum gives null',
      entries: entries_with_scores([SCORE_HIGH, SCORE_LOW, NO_SCORE]),
      minimum_rows: NEED_THREE,
      expected: null,
    },
    {
      label: 'entries without a media id or without a score above zero are skipped',
      entries: [entry_of(null, SCORE_HIGH), entry_of(FIRST_ID, Number.NaN), entry_of(SECOND_ID, NO_SCORE), entry_of(THIRD_ID, SCORE_LOW)],
      minimum_rows: NEED_ONE,
      expected: [THIRD_ROW_INDEX],
    },
    {
      label: 'the row index counts only entries that have a media id',
      entries: [entry_of(null, SCORE_HIGH), ...entries_with_scores([SCORE_MIDDLE, SCORE_LOW])],
      minimum_rows: NEED_TWO,
      expected: [0, 1],
    },
    {
      label: 'a same story title is dropped and too few remaining gives null',
      entries: [entry_linked_to(THIRD_ID, SCORE_HIGH, FOURTH_ID, 'SEQUEL'), entry_of(FOURTH_ID, SCORE_MIDDLE)],
      minimum_rows: NEED_TWO,
      expected: null,
    },
  ])('$label', ({ entries, minimum_rows, expected }) => {
    expect(select_training_rows(entries, minimum_rows)).toEqual(expected);
  });
});

describe('deduplicate_related_scored_entries', () => {
  test('ties go to the more popular title, unknown popularity last, then the earlier row', () => {
    const popularities = [POPULARITY_LOW, POPULARITY_HIGH, 0, NO_POPULARITY];
    const entries = popularities.map((popularity, position) => entry_of(FIRST_ID + position, SCORE_MIDDLE, { popularity }));
    expect(deduplicated_rows(entries)).toEqual([1, 0, THIRD_ROW_INDEX, FOURTH_ROW_INDEX]);
  });

  test('relation types ignore case and spaces and other types do not count', () => {
    const edges: readonly relation_edge[] = [
      { relation_type: ' Side_Story ', related_media_id: SECOND_ID },
      { relation_type: 'CHARACTER', related_media_id: THIRD_ID },
      { relation_type: 'PREQUEL', related_media_id: null },
    ];
    const entries = [entry_of(FIRST_ID, SCORE_HIGH, { relation_edges: edges }), ...entries_with_scores([0, SCORE_MIDDLE, SCORE_LOW]).slice(1)];
    expect(deduplicated_rows(entries)).toEqual([0, THIRD_ROW_INDEX]);
  });

  test.each(['COMPILATION', 'CONTAINS'])('a compilation and what it holds are one story, listed as %s', (relation_type) => {
    const entries = [entry_linked_to(FIRST_ID, SCORE_HIGH, SECOND_ID, relation_type), entry_of(SECOND_ID, SCORE_MIDDLE)];
    expect(select_training_rows(entries, MINIMUM_ROWS_PER_SIDE)).toEqual([0]);
  });

  test('a relation only counts from the title that lists it', () => {
    const entries = [entry_linked_to(FIRST_ID, SCORE_LOW, SECOND_ID, 'ADAPTATION'), entry_of(SECOND_ID, SCORE_HIGH)];
    const listed_rows = deduplicated_rows(entries);
    expect(listed_rows).toEqual([1, 0]);
  });
});
