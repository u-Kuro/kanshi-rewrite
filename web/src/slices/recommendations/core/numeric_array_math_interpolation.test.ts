import { describe, expect, it } from 'vitest';
import { interpolated_value_at } from './numeric_array_math';

const X_FIRST = 1;
const X_SECOND = 2;
const X_THIRD = 4;
const X_REPEAT_LAST = 3;
const Y_FIRST = 10;
const Y_SECOND = 20;
const Y_THIRD = 60;
const Y_REPEAT_THIRD = 30;
const Y_REPEAT_FOURTH = 40;
const QUERY_BETWEEN_FIRST_TWO = 1.5;
const QUERY_BETWEEN_LAST_TWO = 3;
const QUERY_ABOVE_LAST = 5;
const QUERY_AFTER_REPEAT = 2.5;
const QUERY_FOR_NOT_A_NUMBER_X = 0.5;
const Y_BETWEEN_FIRST_TWO = 15;
const Y_BETWEEN_LAST_TWO = 40;
const Y_AFTER_REPEAT = 35;

const KNOWN_X_VALUES = new Float64Array([X_FIRST, X_SECOND, X_THIRD]);
const KNOWN_Y_VALUES = new Float64Array([Y_FIRST, Y_SECOND, Y_THIRD]);
const REPEATED_X_VALUES = new Float64Array([X_FIRST, X_SECOND, X_SECOND, X_REPEAT_LAST]);
const REPEATED_Y_VALUES = new Float64Array([Y_FIRST, Y_SECOND, Y_REPEAT_THIRD, Y_REPEAT_FOURTH]);
const NOT_A_NUMBER_X_VALUES = new Float64Array(KNOWN_X_VALUES.length).fill(Number.NaN);

type known_points = { readonly name: string; readonly known_x_values: Float64Array; readonly known_y_values: Float64Array };
type interpolation_case = known_points & { readonly query_value: number; readonly expected_value: number };

function on_base_points(name: string, query_value: number, expected_value: number): interpolation_case {
  return { name, known_x_values: KNOWN_X_VALUES, known_y_values: KNOWN_Y_VALUES, query_value, expected_value };
}

const INTERPOLATION_CASES: readonly interpolation_case[] = [
  on_base_points('below the first x gives the first y', 0, Y_FIRST),
  on_base_points('exactly the first x', X_FIRST, Y_FIRST),
  on_base_points('between the first two x values', QUERY_BETWEEN_FIRST_TWO, Y_BETWEEN_FIRST_TWO),
  on_base_points('exactly a middle x', X_SECOND, Y_SECOND),
  on_base_points('between the last two x values', QUERY_BETWEEN_LAST_TWO, Y_BETWEEN_LAST_TWO),
  on_base_points('exactly the last x', X_THIRD, Y_THIRD),
  on_base_points('above the last x gives the last y', QUERY_ABOVE_LAST, Y_THIRD),
  { name: 'a repeated x gives the right-most y', known_x_values: REPEATED_X_VALUES, known_y_values: REPEATED_Y_VALUES, query_value: X_SECOND, expected_value: Y_REPEAT_THIRD },
  {
    name: 'after a repeated x it goes on from the right-most y',
    known_x_values: REPEATED_X_VALUES,
    known_y_values: REPEATED_Y_VALUES,
    query_value: QUERY_AFTER_REPEAT,
    expected_value: Y_AFTER_REPEAT,
  },
  {
    name: 'known x values that are not numbers give the first y',
    known_x_values: NOT_A_NUMBER_X_VALUES,
    known_y_values: KNOWN_Y_VALUES,
    query_value: QUERY_FOR_NOT_A_NUMBER_X,
    expected_value: Y_FIRST,
  },
];

const UNUSABLE_POINTS: readonly known_points[] = [
  { name: 'no known points', known_x_values: new Float64Array(0), known_y_values: new Float64Array(0) },
  { name: 'fewer y values than x values', known_x_values: KNOWN_X_VALUES, known_y_values: KNOWN_Y_VALUES.subarray(0, 1) },
];

describe('interpolated_value_at', () => {
  it.each(INTERPOLATION_CASES)('gives the numpy answer: $name', ({ known_x_values, known_y_values, query_value, expected_value }) => {
    expect(interpolated_value_at(query_value, known_x_values, known_y_values)).toBe(expected_value);
  });

  it.each(UNUSABLE_POINTS)('rejects $name', ({ known_x_values, known_y_values }) => {
    expect(() => interpolated_value_at(0, known_x_values, known_y_values)).toThrow(RangeError);
  });
});
