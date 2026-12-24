import { CONTAINER_FAILURE_REASONS, container_format_error } from './container_errors';

export type record_tally = Map<string, number>;

export function create_record_tally(): record_tally {
  return new Map();
}

type declared_record_counts = Readonly<Record<string, number>>;

export function register_record(declared_counts: declared_record_counts, tally: record_tally, record_kind: string): void {
  const declared_count = Object.hasOwn(declared_counts, record_kind) ? declared_counts[record_kind] : undefined;
  if (declared_count === undefined) {
    throw new container_format_error(CONTAINER_FAILURE_REASONS.count_mismatch, `record kind ${record_kind} is not declared in recordCounts`);
  }
  const next_count = (tally.get(record_kind) ?? 0) + 1;
  if (next_count > declared_count) {
    throw new container_format_error(CONTAINER_FAILURE_REASONS.count_mismatch, `record kind ${record_kind} has more records than the declared ${String(declared_count)}`);
  }
  tally.set(record_kind, next_count);
}

export function assert_tally_matches_declared(declared_counts: declared_record_counts, tally: record_tally): void {
  for (const [record_kind, declared_count] of Object.entries(declared_counts)) {
    const seen_count = tally.get(record_kind) ?? 0;
    if (seen_count !== declared_count) {
      throw new container_format_error(CONTAINER_FAILURE_REASONS.count_mismatch, `record kind ${record_kind} has ${String(seen_count)} records but ${String(declared_count)} were declared`);
    }
  }
}
