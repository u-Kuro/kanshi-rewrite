import { describe, expect, it } from 'vitest';
import { density_valleys } from './density_valleys';
import { expect_close, parse_numbers } from './density_test_support';
import { gaussian_kde, type gaussian_kde_result } from './gaussian_kde';
import { KDE_SPREAD_MESSAGE } from './gaussian_kde_constants';
import { number_at } from './number_access';

/** The golden values below were produced by running the old readable code (old lines 676-843) in node on the same inputs. */
const GRID_POINT_COUNT = 1004;
const OUTLIER_COUNT = 199;
const OUTLIER_CYCLE = 7;
const OUTLIER_SCALE = 100;
const OUTLIER_VALUE = 1000;
const OUTLIER_LINE = [
  ...Array.from({ length: OUTLIER_COUNT }, (_unused, index) => (index % OUTLIER_CYCLE) / OUTLIER_SCALE),
  OUTLIER_VALUE,
].join(' ');
const KDE_PROBE_INDICES = '0 1 100 250 500 501 750 1002 1003';
const KDE_GOLDEN_CASES = [
  {
    name: 'two separated groups of five and six',
    values: '1 1.1 1.3 1.2 0.9 5 5.2 5.1 4.8 5.5 5.3',
    grid_ends: '0.899 5.501',
    densities: '0.1365377327780086 0.13661955133502465 0.13738020444843052 0.1170292793830237 0.09480804176797906 0.0948743150868177 0.14251269020700935 0.15828934043700002 0.15814128000262423',
    valleys: '456',
  },
  {
    name: 'skewed values with a repeated pair',
    values: '0.2 0.2 0.4 0.7 1.1 1.6 2.2 2.9 3.7 4.6 5.6 6.7',
    grid_ends: '0.199 6.7010000000000005',
    densities: '0.14306724565022408 0.1433620732081645 0.1626844482357504 0.15556801802916523 0.11135198875898564 0.11120509544387995 0.08353743194338323 0.05243319930712306 0.052278833269584345',
    valleys: '',
  },
  {
    name: 'two hundred values with one far outlier',
    values: OUTLIER_LINE,
    grid_ends: '-0.001 1000.001',
    densities: '0.016198191852259545 0.016185616156924217 0.00000414304189710084 5.626599933298198e-25 2.299819347387259e-92 1.0061694448414418e-92 8.0100987290447475e-28 0.00008133083519748236 0.00008139803997766493',
    valleys: '505',
  },
];

function sample_values_of(line: string): Float64Array {
  return Float64Array.from(parse_numbers(line));
}

function kde_result_of(golden_case: { readonly values: string }): gaussian_kde_result {
  return gaussian_kde(sample_values_of(golden_case.values));
}

describe('gaussian_kde', () => {
  it.each(KDE_GOLDEN_CASES)('matches the old code: $name', (golden_case) => {
    const result = kde_result_of(golden_case);
    const expected_ends = parse_numbers(golden_case.grid_ends);
    const expected_densities = parse_numbers(golden_case.densities);
    expect(result.grid_points).toHaveLength(GRID_POINT_COUNT);
    expect(result.density_values).toHaveLength(GRID_POINT_COUNT);
    expect_close(number_at(result.grid_points, 0), number_at(expected_ends, 0));
    expect_close(number_at(result.grid_points, GRID_POINT_COUNT - 1), number_at(expected_ends, 1));
    parse_numbers(KDE_PROBE_INDICES).forEach((probe_index, position) => {
      expect_close(number_at(result.density_values, probe_index), number_at(expected_densities, position));
    });
  });

  it.each(KDE_GOLDEN_CASES)('finds the same valleys as the old code: $name', (valley_case) => {
    const curve_values = kde_result_of(valley_case).density_values;
    expect(density_valleys(curve_values)).toEqual(parse_numbers(valley_case.valleys));
  });

  it('throws when every value is equal', () => {
    expect(() => gaussian_kde(sample_values_of('4 4 4'))).toThrow(KDE_SPREAD_MESSAGE);
  });

  it('throws for a single value and for no values', () => {
    expect(() => gaussian_kde(sample_values_of('4'))).toThrow(KDE_SPREAD_MESSAGE);
    expect(() => gaussian_kde(sample_values_of(''))).toThrow(KDE_SPREAD_MESSAGE);
  });
});
