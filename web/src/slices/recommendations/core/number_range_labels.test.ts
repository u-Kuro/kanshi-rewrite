import { describe, expect, it } from 'vitest';
import { MEDIA_FIELD_NAMES } from '../../../kernel';
import { ALGORITHM_FEATURES } from '../../algorithm_filter';
import { NUMBER_COLUMNS } from './feature_constants';
import { number_range_labels } from './number_range_labels';
import { NUMBER_COLUMN_LABEL_DECIMAL_PLACES, RANGE_LABEL_MAX_DECIMAL_PLACES } from './number_range_labels_constants';

const NO_DECIMALS = 0;
const ONE_DECIMAL = 1;
const WHOLE_CUT = 12;
const WHOLE_SECOND_CUT = 24;
const FRACTION_CUT = 24.5;
const CLOSE_CUT = 12.4;
const LONG_FRACTION_CUT = 0.33333;
const LONGER_FRACTION_CUT = 0.33334;

interface label_case {
  readonly description: string;
  readonly cuts: readonly number[];
  readonly starting_decimal_places: number;
  readonly labels: readonly string[];
}

const LABEL_CASES: readonly label_case[] = [
  {
    description: 'words the open ends and joins the two boundaries of a middle bin',
    cuts: [WHOLE_CUT, WHOLE_SECOND_CUT],
    starting_decimal_places: NO_DECIMALS,
    labels: ['Under 12', '12 - 24', '24 or more'],
  },
  {
    description: 'writes every boundary with the starting decimals, also when a boundary is whole',
    cuts: [WHOLE_CUT, FRACTION_CUT],
    starting_decimal_places: ONE_DECIMAL,
    labels: ['Under 12.0', '12.0 - 24.5', '24.5 or more'],
  },
  {
    description: 'adds decimals to every boundary while two boundaries would read the same',
    cuts: [WHOLE_CUT, CLOSE_CUT],
    starting_decimal_places: NO_DECIMALS,
    labels: ['Under 12.0', '12.0 - 12.4', '12.4 or more'],
  },
  {
    description: 'stops adding decimals at the maximum',
    cuts: [LONG_FRACTION_CUT, LONGER_FRACTION_CUT],
    starting_decimal_places: NO_DECIMALS,
    labels: ['Under 0.3333', '0.3333 - 0.3333', '0.3333 or more'],
  },
  { description: 'gives one label for every value when there is no cut', cuts: [], starting_decimal_places: NO_DECIMALS, labels: ['Any value'] },
];

const DECIMAL_CASES = [
  { column: MEDIA_FIELD_NAMES.episodes, decimal_places: 0 },
  { column: MEDIA_FIELD_NAMES.weighted_score, decimal_places: 1 },
  { column: ALGORITHM_FEATURES.favourites_rate, decimal_places: 2 },
] as const;

describe('number_range_labels', () => {
  it.each(LABEL_CASES)('$description', ({ cuts, starting_decimal_places, labels }) => {
    expect(number_range_labels(Float64Array.from(cuts), starting_decimal_places)).toEqual(labels);
  });
});

describe('the starting decimals of the number columns', () => {
  it.each(DECIMAL_CASES)('start at $decimal_places for $column', ({ column, decimal_places }) => {
    expect(NUMBER_COLUMN_LABEL_DECIMAL_PLACES[column]).toBe(decimal_places);
  });

  it('never start above the maximum', () => {
    const highest_starting_decimal_places = Math.max(...NUMBER_COLUMNS.map((column) => NUMBER_COLUMN_LABEL_DECIMAL_PLACES[column]));
    expect(highest_starting_decimal_places).toBeLessThanOrEqual(RANGE_LABEL_MAX_DECIMAL_PLACES);
  });
});
