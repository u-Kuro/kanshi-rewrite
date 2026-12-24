import { describe, expect, it } from 'vitest';
import { pair_entries_builder, type pair_entries } from './pair_entries';
import { parse_numbers } from './density_test_support';

/** The golden values below were produced by running the old readable class Entries (old lines 1292-1327) in node on the same adds. */
interface golden_pair_case {
  readonly name: string;
  readonly is_banded: boolean;
  /** One add per text, as 'row|items|ranks' with the items and the ranks separated by spaces. */
  readonly adds: readonly string[];
  readonly codes: string;
  readonly pair_rows: string;
  readonly pair_item_codes: string;
  readonly medians: string | null;
  readonly strong_flags: string | null;
}

const GOLDEN_CASES: readonly golden_pair_case[] = [
  {
    name: 'one pair per item without ranks on a base that is not banded',
    is_banded: false,
    adds: ['0|Action Comedy|', '1|Comedy Drama|', '2|Action|'],
    codes: 'Action Comedy Drama',
    pair_rows: '0 0 1 1 2',
    pair_item_codes: '0 1 1 2 0',
    medians: null,
    strong_flags: null,
  },
  {
    name: 'an odd count of ranks takes the middle rank',
    is_banded: true,
    adds: ['0|Shonen Seinen|5 9', '1|Shonen|2', '2|Shonen Josei|8 4'],
    codes: 'Shonen Seinen Josei',
    pair_rows: '0 0 1 2 2',
    pair_item_codes: '0 1 0 0 2',
    medians: '5 9 4',
    strong_flags: '0 0 0 1 0',
  },
  {
    name: 'an even count takes the mean of the two middle ranks',
    is_banded: true,
    adds: ['0|Mecha|1.5', '1|Mecha Space|4 2', '2|Mecha|9', '3|Mecha|6.25'],
    codes: 'Mecha Space',
    pair_rows: '0 1 1 2 3',
    pair_item_codes: '0 0 1 0 0',
    medians: '5.125 2',
    strong_flags: '0 0 0 1 1',
  },
  {
    name: 'a rank equal to the median is not strong',
    is_banded: true,
    adds: ['0|Idol|3', '1|Idol|3'],
    codes: 'Idol',
    pair_rows: '0 1',
    pair_item_codes: '0 0',
    medians: '3',
    strong_flags: '0 0',
  },
  {
    name: 'a row without items adds no pair',
    is_banded: true,
    adds: ['0||', '1|Sports|8'],
    codes: 'Sports',
    pair_rows: '1',
    pair_item_codes: '0',
    medians: '8',
    strong_flags: '0',
  },
  {
    name: 'no rows at all',
    is_banded: true,
    adds: [],
    codes: '',
    pair_rows: '',
    pair_item_codes: '',
    medians: '',
    strong_flags: '',
  },
];

const WORD_SEPARATOR = ' ';
const ADD_FIELD_SEPARATOR = '|';
const NO_TEXT = '';

function words_of(text: string): string[] {
  return text.split(WORD_SEPARATOR).filter((word) => word !== NO_TEXT);
}

function joined_numbers(numbers: ArrayLike<number> | null): string | null {
  return numbers === null ? null : Array.from(numbers).join(WORD_SEPARATOR);
}

function entries_of_case(pair_case: golden_pair_case): pair_entries {
  const builder = new pair_entries_builder(pair_case.is_banded);
  for (const add_text of pair_case.adds) {
    const [row_text = NO_TEXT, items_text = NO_TEXT, ranks_text = NO_TEXT] = add_text.split(ADD_FIELD_SEPARATOR);
    builder.add_row_pairs(Number(row_text), words_of(items_text), parse_numbers(ranks_text));
  }
  return builder.finish();
}

describe('pair_entries_builder', () => {
  it.each(GOLDEN_CASES)('matches the old Entries: $name', (pair_case) => {
    const entries = entries_of_case(pair_case);
    expect(Array.from(entries.item_codes.keys()).join(WORD_SEPARATOR)).toBe(pair_case.codes);
    expect(joined_numbers(entries.row_of_pair)).toBe(pair_case.pair_rows);
    expect(joined_numbers(entries.item_code_of_pair)).toBe(pair_case.pair_item_codes);
    expect(joined_numbers(entries.median_rank_of_item_code)).toBe(pair_case.medians);
    expect(joined_numbers(entries.is_strong_pair)).toBe(pair_case.strong_flags);
  });

  it('keeps a number and a text of the same digits apart', () => {
    const builder = new pair_entries_builder(false);
    builder.add_row_pairs(0, ['1', 1]);
    expect(builder.finish().item_codes).toEqual(new Map<string | number, number>([['1', 0], [1, 1]]));
  });

  it('adds nothing when a banded row has fewer ranks than items', () => {
    const builder = new pair_entries_builder(true);
    expect(() => {
      builder.add_row_pairs(0, ['Action', 'Drama'], parse_numbers('4'));
    }).toThrow(RangeError);
    const entries = builder.finish();
    expect(entries.item_codes.size).toBe(0);
    expect(entries.row_of_pair.length).toBe(0);
  });
});
