import { INDEX_OUT_OF_RANGE_MESSAGE } from './seeded_random_generator_constants';

/** The number at an index of a numeric array. Reading past either end throws, because noUncheckedIndexedAccess makes a plain read possibly undefined. */
export function number_at(values: ArrayLike<number>, index: number): number {
  const value = values[index];
  if (value === undefined) {
    throw new RangeError(`${INDEX_OUT_OF_RANGE_MESSAGE}: ${String(index)} of ${String(values.length)}`);
  }
  return value;
}

export function positions_in_ascending_order(values: Float64Array): number[] {
  return Array.from(values.keys()).sort((left, right) => number_at(values, left) - number_at(values, right));
}
