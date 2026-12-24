export function require_non_negative_number(candidate: number, candidate_name: string, must_be_integer: boolean): number {
  const has_valid_shape = must_be_integer ? Number.isSafeInteger(candidate) : Number.isFinite(candidate);
  if (!has_valid_shape || candidate < 0) {
    const expected_shape = must_be_integer ? 'integer' : 'number';
    throw new RangeError(`${candidate_name} must be a non-negative ${expected_shape}, received ${String(candidate)}`);
  }
  return candidate;
}
