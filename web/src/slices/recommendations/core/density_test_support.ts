import { expect } from 'vitest';
import { NEGLIGIBLE_NUMBER } from './negligible_number_constants';

/** Allowed relative difference when a result is compared with a golden value from the old code. */
export const RELATIVE_TOLERANCE = NEGLIGIBLE_NUMBER;

export function expect_close(actual: number, expected: number): void {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(RELATIVE_TOLERANCE * Math.abs(expected));
}

/** Space-separated numbers from a test string; an empty string gives no numbers. */
export function parse_numbers(line: string): number[] {
  return line
    .split(' ')
    .filter((part) => part !== '')
    .map((part) => Number(part));
}
