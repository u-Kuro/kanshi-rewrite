import { describe, expect, it } from 'vitest';
import { kdi_transform, type kdi_transform_result } from './kdi_transform';
import { number_at, positions_in_ascending_order } from './number_access';

/** The golden values below were produced by running the old readable code (old lines 676-798) in node on the same inputs. */
const RELATIVE_TOLERANCE = 1e-9;
const ROUND_TRIP_TOLERANCE = 1e-9;
const UNIT_SLACK = 1e-12;
const LARGE_COUNT = 1200;
const LARGE_STEP = 389;
const LARGE_MODULUS = 977;
const LARGE_DIVISOR = 31;
const UNIT_PROBES = '0 0.05 0.25 0.5 0.75 0.95 1';
const GOLDEN_CASES = [
  {
    name: 'two values',
    values: '3 7',
    transformed: '0 1',
    inverses: '3 3.2 4 5 6 6.8 7',
  },
  {
    name: 'two separated groups of five and six',
    values: '1 1.1 1.3 1.2 0.9 5 5.2 5.1 4.8 5.5 5.3',
    transformed: '0.018458948517982673 0.03691789703596535 0.0738357940719307 0.05537684555394794 0 0.896265600731474 0.9378700907141259 0.9171601209521676 0.8526923106708083 1 0.9585800604760838',
    inverses: '0.8999999999999999 1.1708713334960013 2.1710922055439075 3.2724366968800833 4.339423884621842 5.2585703862694935 5.5',
  },
  {
    name: 'skewed values with a repeated pair',
    values: '0.2 0.2 0.4 0.7 1.1 1.6 2.2 2.9 3.7 4.6 5.6 6.7',
    transformed: '0 0 0.03434397269034721 0.08585993172586812 0.1594533646798689 0.25507877679613006 0.3719982701871167 0.5038568161920102 0.6424335743346734 0.7756030739473384 0.8982735444297936 1',
    inverses: '0.20000000000000018 0.4911719063534724 1.5737203007472202 2.878923239011511 4.413248712613549 6.146213505349498 6.700000000000001',
  },
  {
    name: 'forty values spread over eight units',
    values: '0 3.4 6.8 2 5.4 0.6 4 7.4 2.6 6 1.2 4.6 8 3.2 6.6 1.8 5.2 0.4 3.8 7.2 2.4 5.8 1 4.4 7.8 3 6.4 1.6 5 0.2 3.6 7 2.2 5.6 0.8 4.2 7.6 2.8 6.2 1.4',
    transformed: '0 0.4147059372736572 0.8822475757392012 0.2186442557274696 0.705402999091954 0.05570383435106735 0.5030617749953933 0.9454299294651733 0.29994763430426696 0.7856693973462746 0.12019646172759847 0.5913237051958454 1 0.38553952004314446 0.8593704906134807 0.19283597462770102 0.6774913191074257 0.03627596735210719 0.4735315356145082 0.9253582663197623 0.27227292195298225 0.7595623372985449 0.09772248187790333 0.5620313299519293 0.9825823792671831 0.3566488858459618 0.8356244563015005 0.16778890170851912 0.6491237168940711 0.017749281247041233 0.4440581892024461 0.9042408516836763 0.24514714572345533 0.7327840896830761 0.0761415527389562 0.5325839705663992 0.9644362829202408 0.3280971874115795 0.8110420335706756 0.14356080898426626',
    inverses: '0 0.5433389644370756 2.2362151933750507 3.979271102546881 5.727935406579183 7.446403344787833 8',
  },
];
const LARGE_SAMPLE_INDICES = '0 1 2 100 599 600 1198 1199';
const LARGE_TRANSFORMED_SAMPLES = '0 0.3797989065579006 0.8342601566987854 0.8530054523941156 0.49674305029992155 0.9229948306871741 0.9959755920721655 0.3714033528342044';
const LARGE_INVERSES = '0 2.214762981254175 8.940305364363159 15.730793344369367 22.524189185820713 29.262119961540616 31.483870967741936';

function numbers_from(text: string): Float64Array {
  return new Float64Array(text.split(' ').map((part) => Number(part)));
}

function expect_close_to_text(actual: ArrayLike<number>, expected_text: string): void {
  const expected = numbers_from(expected_text);
  expect(actual).toHaveLength(expected.length);
  for (let index = 0; index < expected.length; index += 1) {
    const expected_value = number_at(expected, index);
    const allowed_difference = RELATIVE_TOLERANCE * Math.abs(expected_value);
    expect(Math.abs(number_at(actual, index) - expected_value)).toBeLessThanOrEqual(allowed_difference);
  }
}

function inverses_of(transform: kdi_transform_result): Float64Array {
  return numbers_from(UNIT_PROBES).map((probe) => transform.inverse(probe));
}

function transformed_in_value_order(values: Float64Array, transformed: Float64Array): Float64Array {
  const order = positions_in_ascending_order(values);
  return Float64Array.from(order, (index) => number_at(transformed, index));
}

function large_values(): Float64Array {
  return Float64Array.from({ length: LARGE_COUNT }, (_unused, index) => ((index * LARGE_STEP) % LARGE_MODULUS) / LARGE_DIVISOR);
}

describe('kdi_transform', () => {
  it.each(GOLDEN_CASES)('reproduces the old transform and inverse: $name', ({ values, transformed, inverses }) => {
    const transform = kdi_transform(numbers_from(values));
    expect_close_to_text(transform.transformed, transformed);
    expect_close_to_text(inverses_of(transform), inverses);
  });

  it('reproduces the old transform when there are more values than quantile levels', () => {
    const transform = kdi_transform(large_values());
    const sampled = numbers_from(LARGE_SAMPLE_INDICES).map((sample_index) => number_at(transform.transformed, sample_index));
    expect_close_to_text(sampled, LARGE_TRANSFORMED_SAMPLES);
    expect_close_to_text(inverses_of(transform), LARGE_INVERSES);
  });

  it.each(GOLDEN_CASES)('maps values monotonically into 0..1: $name', ({ values: values_text }) => {
    const source_values = numbers_from(values_text);
    const ordered = transformed_in_value_order(source_values, kdi_transform(source_values).transformed);
    ordered.forEach((unit_value, position) => {
      expect(unit_value).toBeGreaterThanOrEqual(-UNIT_SLACK);
      expect(unit_value).toBeLessThanOrEqual(1 + UNIT_SLACK);
      expect(unit_value).toBeGreaterThanOrEqual(number_at(ordered, Math.max(position - 1, 0)) - UNIT_SLACK);
    });
  });

  it.each(GOLDEN_CASES)('gives the data back through the inverse: $name', ({ values }) => {
    const parsed = numbers_from(values);
    const transform = kdi_transform(parsed);
    const tolerance = ROUND_TRIP_TOLERANCE * (Math.max(...parsed) - Math.min(...parsed));
    parsed.forEach((value, index) => {
      expect(Math.abs(transform.inverse(number_at(transform.transformed, index)) - value)).toBeLessThanOrEqual(tolerance);
    });
  });

  it('refuses fewer than two values', () => {
    expect(() => kdi_transform(new Float64Array(1))).toThrow(RangeError);
    expect(() => kdi_transform(new Float64Array(0))).toThrow(RangeError);
  });
});
