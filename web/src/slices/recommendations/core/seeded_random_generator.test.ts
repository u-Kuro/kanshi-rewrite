import { describe, expect, it } from 'vitest';
import { create_seeded_random_generator } from './seeded_random_generator';
import { MAXIMUM_POPULATION_SIZE } from './seeded_random_generator_constants';

/** Reference values printed by numpy 2.5.3: numpy.random.default_rng(seed).random(5) and .choice(n, size, replace=False). */
type numpy_random_vector = { readonly seed: number; readonly values: readonly number[] };
type choice_sizes = { readonly population_size: number; readonly sample_size: number };
type numpy_choice_vector = choice_sizes & {
  readonly first_values: readonly number[];
  readonly value_sum: number;
  readonly last_values: readonly number[];
};
type seed_case = { readonly seed: number | bigint };

const LARGE_SEED = 1099511627783; // 2 ** 40 + 7: needs a second 32-bit entropy word
const CHOICE_SEED = 0;
const FIRST_VALUES_COUNT = 10;
const LAST_VALUES_COUNT = 3;
const REPEATED_POPULATION_SIZE = 100;
const REPEATED_SAMPLE_SIZE = 10;
const NUMBER_SEPARATOR = ' ';

function numbers_of(text: string): number[] {
  return text.split(NUMBER_SEPARATOR).map((token) => Number(token));
}

const NUMPY_RANDOM_VECTORS: readonly numpy_random_vector[] = [
  { seed: 0, values: numbers_of('0.6369616873214543 0.2697867137638703 0.04097352393619469 0.016527635528529094 0.8132702392002724') },
  { seed: 1, values: numbers_of('0.5118216247002567 0.9504636963259353 0.14415961271963373 0.9486494471372439 0.31183145201048545') },
  { seed: LARGE_SEED, values: numbers_of('0.829812891829413 0.25530515834910417 0.15379071585298754 0.6745045458676086 0.7388407191925654') },
];

/** (10, 3) and (20000, 100) take Floyd's algorithm; (20000, 15000) takes the tail shuffle. */
const NUMPY_CHOICE_VECTORS: readonly numpy_choice_vector[] = [
  { population_size: 10, sample_size: 3, first_values: numbers_of('5 9 6'), value_sum: 20, last_values: numbers_of('5 9 6') },
  {
    population_size: 20000,
    sample_size: 15000,
    first_values: numbers_of('19445 3758 873 14393 9426 16932 9329 9151 4049 11118'),
    value_sum: 150040222,
    last_values: numbers_of('10221 12738 17012'),
  },
  {
    population_size: 20000,
    sample_size: 100,
    first_values: numbers_of('5276 440 6754 14379 1779 10491 669 15243 16192 9591'),
    value_sum: 1020706,
    last_values: numbers_of('3501 18660 8040'),
  },
];

const DISTINCT_CHOICE_SIZES: readonly choice_sizes[] = [
  { population_size: 50, sample_size: 20 },
  { population_size: 50, sample_size: 50 },
  { population_size: 50, sample_size: 0 },
  { population_size: 0, sample_size: 0 },
  { population_size: 20000, sample_size: 15000 },
  { population_size: 20000, sample_size: 100 },
];

const INVALID_SEEDS: readonly seed_case[] = [
  { seed: -1 },
  { seed: 1.5 },
  { seed: Number.NaN },
  { seed: Number.MAX_SAFE_INTEGER + 1 },
  { seed: -1n },
];

const INVALID_CHOICE_SIZES: readonly choice_sizes[] = [
  { population_size: 5, sample_size: 6 },
  { population_size: 5, sample_size: -1 },
  { population_size: -1, sample_size: 0 },
  { population_size: 5.5, sample_size: 1 },
  { population_size: 5, sample_size: 1.5 },
  { population_size: MAXIMUM_POPULATION_SIZE + 1, sample_size: 1 },
];

function sum_of(values: Int32Array): number {
  return values.reduce((total, value) => total + value, 0);
}

function choose_sample(seed: number, sizes: choice_sizes): Int32Array {
  const sample = create_seeded_random_generator(seed).choice(sizes.population_size, sizes.sample_size);
  expect(sample).toHaveLength(sizes.sample_size);
  return sample;
}

describe('create_seeded_random_generator', () => {
  it.each(NUMPY_RANDOM_VECTORS)('random() matches numpy for seed $seed', ({ seed, values }) => {
    const generator = create_seeded_random_generator(seed);
    expect(values.map(() => generator.random())).toEqual(values);
  });

  it('treats a bigint seed like the same number', () => {
    const from_number = create_seeded_random_generator(LARGE_SEED);
    const from_bigint = create_seeded_random_generator(BigInt(LARGE_SEED));
    expect(from_bigint.random()).toBe(from_number.random());
  });

  it.each(NUMPY_CHOICE_VECTORS)('choice($population_size, $sample_size) matches numpy for seed 0', (vector) => {
    const sample = choose_sample(CHOICE_SEED, vector);
    expect(Array.from(sample.subarray(0, FIRST_VALUES_COUNT))).toEqual(vector.first_values);
    expect(Array.from(sample.subarray(sample.length - LAST_VALUES_COUNT))).toEqual(vector.last_values);
    expect(sum_of(sample)).toBe(vector.value_sum);
  });

  it.each(DISTINCT_CHOICE_SIZES)('choice($population_size, $sample_size) gives distinct integers inside the population', (sizes) => {
    const sample = choose_sample(LARGE_SEED, sizes);
    expect(new Set(sample).size).toBe(sizes.sample_size);
    expect(sample.every((value) => value >= 0 && value < sizes.population_size)).toBe(true);
  });

  it('repeats for the same seed and differs between seeds', () => {
    const first = create_seeded_random_generator(CHOICE_SEED);
    const second = create_seeded_random_generator(CHOICE_SEED);
    const other = create_seeded_random_generator(LARGE_SEED);
    expect(first.choice(REPEATED_POPULATION_SIZE, REPEATED_SAMPLE_SIZE)).toEqual(
      second.choice(REPEATED_POPULATION_SIZE, REPEATED_SAMPLE_SIZE),
    );
    expect(first.random()).toBe(second.random());
    expect(first.random()).not.toBe(other.random());
  });

  it('keeps random() inside [0, 1) for a null seed', () => {
    const generator = create_seeded_random_generator(null);
    for (let draw = 0; draw < FIRST_VALUES_COUNT; draw += 1) {
      const value = generator.random();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it.each(INVALID_SEEDS)('rejects the seed $seed', ({ seed }) => {
    expect(() => create_seeded_random_generator(seed)).toThrow(RangeError);
  });

  it.each(INVALID_CHOICE_SIZES)('rejects choice($population_size, $sample_size)', ({ population_size, sample_size }) => {
    expect(() => create_seeded_random_generator(CHOICE_SEED).choice(population_size, sample_size)).toThrow(RangeError);
  });
});
