import { describe, expect, it } from 'vitest';
import { make_levels_contiguous } from './contiguous_levels';
import { parse_numbers } from './density_test_support';

/** The golden values below were produced by running the old readable code (old lines 1047-1105) in node on the same inputs. */
interface golden_contiguous_case {
  readonly name: string;
  readonly counts: string;
  readonly levels: string;
  readonly contiguous: string;
}

const GOLDEN_CASES: readonly golden_contiguous_case[] = [
  {
    name: 'two broken levels next to each other need no cut',
    counts: '10 1 1 10 10 1',
    levels: '1 0 0 1 1 0',
    contiguous: '0 0 0 1 1 1',
  },
  {
    name: 'one cut splits the breakers between two anchors',
    counts: '2 3 4 20 3 25 30 40',
    levels: '0 0 0 1 0 1 1 1',
    contiguous: '0 0 0 0 0 1 1 1',
  },
  {
    name: 'a broken middle level between two anchors',
    counts: '1 2 3 4 30 5 40 50 60',
    levels: '0 0 1 1 2 1 2 2 2',
    contiguous: '0 0 1 1 1 1 2 2 2',
  },
  {
    name: 'the item total breaks a tie between equal runs',
    counts: '5 5 9 1',
    levels: '0 1 0 1',
    contiguous: '1 1 0 0',
  },
];

describe('make_levels_contiguous', () => {
  it.each(GOLDEN_CASES)('matches the old contiguous levels: $name', (golden_case) => {
    const repaired_levels = make_levels_contiguous(parse_numbers(golden_case.counts), Int32Array.from(parse_numbers(golden_case.levels)));
    expect(Array.from(repaired_levels)).toEqual(parse_numbers(golden_case.contiguous));
  });

  it('returns the very same array when every level is already one run', () => {
    const already_contiguous = Int32Array.from(parse_numbers('0 0 1 1 2'));
    expect(make_levels_contiguous(parse_numbers('4 5 6 7 8'), already_contiguous)).toBe(already_contiguous);
  });

  it('leaves empty levels empty', () => {
    expect(make_levels_contiguous([], new Int32Array(0))).toHaveLength(0);
  });
});
