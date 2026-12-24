/** The plain mean, summed from the first value to the last (the old arrayMean): a list without values, or a mean that is not a number, gives 0. */
export function mean_or_zero(values: readonly number[]): number {
  let value_sum = 0;
  for (const value of values) {
    value_sum += value;
  }
  const mean_value = value_sum / values.length;
  return Number.isNaN(mean_value) ? 0 : mean_value;
}
