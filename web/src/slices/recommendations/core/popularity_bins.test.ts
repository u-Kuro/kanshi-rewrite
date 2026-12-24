import { describe, expect, it } from 'vitest';
import { KERNEL_BIN_COUNT } from './popularity_bins_constants';
import { popularity_bins } from './popularity_bins';
import { parse_numbers } from './density_test_support';

/** The golden values below were produced by running the old readable function popularityBins (old lines 1329-1338, KERNEL_BINS from old line 54) in node on the same inputs. */
interface golden_bins_case {
  readonly name: string;
  /** The popularity of each row, row 0 first. */
  readonly popularity: string;
  /** The rows of each media type, the types separated by a bar. */
  readonly groups: string;
  readonly bins: string;
}

const GOLDEN_CASES: readonly golden_bins_case[] = [
  {
    name: 'the most popular title of a group gets the lowest bin',
    popularity: '500 100 900 300',
    groups: '0 1 2 3',
    bins: '375 875 125 625',
  },
  {
    name: 'unknown popularity ranks last in its group',
    popularity: 'NaN 40 NaN 70 10',
    groups: '0 1 2 3 4',
    bins: '700 300 900 100 500',
  },
  {
    name: 'two media types rank apart',
    popularity: '90 10 50 70 30 20',
    groups: '0 1 2|3 4 5',
    bins: '166 833 500 166 500 833',
  },
  {
    name: 'equal popularity keeps the listed row order',
    popularity: '8 8 8 8',
    groups: '3 2 1 0',
    bins: '875 625 375 125',
  },
  {
    name: 'a single title sits in the middle bin',
    popularity: '12 6',
    groups: '1|0',
    bins: '500 500',
  },
  {
    name: 'a row in no media type keeps bin 0',
    popularity: '5 9 1',
    groups: '0 1',
    bins: '750 250 0',
  },
  {
    name: 'only unknown popularity keeps the listed order',
    popularity: 'NaN NaN NaN',
    groups: '2 0 1',
    bins: '500 833 166',
  },
];

const GROUP_SEPARATOR = '|';

function bins_of_case(bins_case: golden_bins_case): string {
  const rows_by_media_type = bins_case.groups.split(GROUP_SEPARATOR).map((group_text) => parse_numbers(group_text));
  return Array.from(popularity_bins(rows_by_media_type, Float64Array.from(parse_numbers(bins_case.popularity)))).join(' ');
}

describe('popularity_bins', () => {
  it.each(GOLDEN_CASES)('matches the old popularityBins: $name', (bins_case) => {
    expect(bins_of_case(bins_case)).toBe(bins_case.bins);
  });

  it('uses the whole bin range when there are more titles than bins', () => {
    const title_count = KERNEL_BIN_COUNT + 1;
    const rows = Array.from({ length: title_count }, (_unused, row) => row);
    const bins = popularity_bins([rows], Float64Array.from(rows));
    expect(Math.min(...bins)).toBe(0);
    expect(Math.max(...bins)).toBe(KERNEL_BIN_COUNT - 1);
  });
});
