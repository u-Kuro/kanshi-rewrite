import { describe, expect, it } from 'vitest';
import { row_of, rows_for_media } from './feature_row_test_support';
import { build_training_input, encode_rows } from './training_matrix';
import type { row_encoder } from './training_matrix';
import { MISSING_TRAINING_ROW_MESSAGE } from './training_matrix_constants';

const FIRST_MEDIA_ID = 11;
const SECOND_MEDIA_ID = 12;
const THIRD_MEDIA_ID = 13;
const UNKNOWN_CELL = Number.NaN;
const COLUMN_COUNT = 3;
const NO_VALUES = 0;
const ID_BEYOND_FLOAT32 = 16_777_217;
const FIRST_SCORE = 70;
const SECOND_SCORE = 55;
const THIRD_SCORE = 90;
const MIDDLE_POSITION = 1;
const LAST_POSITION = 2;
const POSITION_PAST_THE_LIST = 5;

/** Writes the id, the id twice and one cell without a value. */
const FAKE_ENCODER: row_encoder = {
  feature_count: COLUMN_COUNT,
  encode_row_into(row, target) {
    target.set([row.media_id, row.media_id + row.media_id, UNKNOWN_CELL]);
  },
};

const LISTED_ROWS = rows_for_media([FIRST_MEDIA_ID, SECOND_MEDIA_ID, THIRD_MEDIA_ID]);
const LISTED_SCORES = [FIRST_SCORE, SECOND_SCORE, THIRD_SCORE];

describe('encode_rows', () => {
  it('lays the rows out one after the other and keeps a cell without a value as NaN', () => {
    const feature_values = encode_rows(FAKE_ENCODER, LISTED_ROWS.slice(MIDDLE_POSITION));
    expect([...feature_values]).toEqual([SECOND_MEDIA_ID, SECOND_MEDIA_ID + SECOND_MEDIA_ID, UNKNOWN_CELL, THIRD_MEDIA_ID, THIRD_MEDIA_ID + THIRD_MEDIA_ID, UNKNOWN_CELL]);
  });

  it('gives no values for no rows', () => {
    expect(encode_rows(FAKE_ENCODER, [])).toHaveLength(NO_VALUES);
  });

  it('rounds every value to a 32 bit float', () => {
    const [first_value] = encode_rows(FAKE_ENCODER, [row_of({ media_id: ID_BEYOND_FLOAT32 })]);
    expect(first_value).toBe(Math.fround(ID_BEYOND_FLOAT32));
    expect(first_value).not.toBe(ID_BEYOND_FLOAT32);
  });
});

describe('build_training_input', () => {
  it('takes the rows and the raw scores at the training positions, in that order', () => {
    const training_positions = [LAST_POSITION, MIDDLE_POSITION];
    const input = build_training_input(FAKE_ENCODER, LISTED_ROWS, LISTED_SCORES, training_positions);
    expect(input.row_count).toBe(training_positions.length);
    expect(input.column_count).toBe(COLUMN_COUNT);
    expect([...input.labels]).toEqual([THIRD_SCORE, SECOND_SCORE]);
    expect([...input.feature_values]).toEqual([THIRD_MEDIA_ID, THIRD_MEDIA_ID + THIRD_MEDIA_ID, UNKNOWN_CELL, SECOND_MEDIA_ID, SECOND_MEDIA_ID + SECOND_MEDIA_ID, UNKNOWN_CELL]);
  });

  it('gives an empty input when no position trains', () => {
    const input = build_training_input(FAKE_ENCODER, LISTED_ROWS, LISTED_SCORES, []);
    expect(input.row_count).toBe(NO_VALUES);
    expect(input.feature_values).toHaveLength(NO_VALUES);
    expect(input.labels).toHaveLength(NO_VALUES);
  });

  it('refuses a position past the listed rows', () => {
    expect(() => build_training_input(FAKE_ENCODER, LISTED_ROWS, LISTED_SCORES, [POSITION_PAST_THE_LIST])).toThrow(MISSING_TRAINING_ROW_MESSAGE);
  });
});
