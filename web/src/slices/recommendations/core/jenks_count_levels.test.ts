import { describe, expect, it } from 'vitest';
import { jenks_count_levels } from './jenks_count_levels';
import { parse_numbers } from './density_test_support';

/** The golden values below were produced by running the old readable code (old lines 997-1045) in node on the same inputs. */
interface golden_levels_case {
  readonly name: string;
  readonly counts: string;
  readonly weights: string;
  readonly target: number;
  readonly levels: string;
}

const GOLDEN_CASES: readonly golden_levels_case[] = [
  {
    name: 'two separated groups of counts',
    counts: '1 2 3 50 60 70',
    weights: '4 3 2 1 1 1',
    target: 0.98,
    levels: '0 1 1 2 2 2',
  },
  {
    name: 'a single distinct count',
    counts: '5',
    weights: '3',
    target: 0.98,
    levels: '0',
  },
  {
    name: 'counts within noise of each other',
    counts: '10 11 12',
    weights: '1 1 1',
    target: 0.98,
    levels: '0 0 0',
  },
  {
    name: 'a lower fit target stops earlier',
    counts: '1 2 4 8 16 32 64 128',
    weights: '5 4 3 3 2 2 1 1',
    target: 0.5,
    levels: '0 0 0 1 1 1 1 1',
  },
  {
    name: 'a full fit target keeps splitting',
    counts: '1 2 4 8 16 32 64 128',
    weights: '5 4 3 3 2 2 1 1',
    target: 1,
    levels: '0 1 2 3 4 5 6 7',
  },
  {
    name: 'a long run of growing counts',
    counts: '1 2 3 5 8 13 21 34 55 89 144 233',
    weights: '30 20 15 10 8 6 4 3 2 2 1 1',
    target: 0.98,
    levels: '0 1 2 3 3 4 4 5 5 6 6 6',
  },
  {
    name: 'equal value weights and a loose target',
    counts: '2 3 5 7 11 13 17 19 23 29',
    weights: '1 1 1 1 1 1 1 1 1 1',
    target: 0.9,
    levels: '0 0 1 1 2 2 3 3 3 3',
  },
];

describe('jenks_count_levels', () => {
  it.each(GOLDEN_CASES)('matches the old levels: $name', (old_case) => {
    const found_levels = jenks_count_levels(parse_numbers(old_case.counts), parse_numbers(old_case.weights), old_case.target);
    expect(Array.from(found_levels)).toEqual(parse_numbers(old_case.levels));
  });

  it('gives no levels for no counts', () => {
    expect(jenks_count_levels([], [], 1)).toHaveLength(0);
  });
});
