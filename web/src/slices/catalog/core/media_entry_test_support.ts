import { describe, expect, it } from 'vitest';
import { MEDIA_FIELD_NAMES } from '../../../kernel';
import * as valibot from 'valibot';

export interface rejected_case {
  readonly description: string;
  readonly changes: Readonly<Record<string, unknown>>;
}

export interface media_record_suite {
  readonly suite_name: string;
  readonly schema: valibot.GenericSchema;
  readonly valid_record: Readonly<Record<string, unknown>>;
  /** Fields of the valid record that AniList may leave out, each set to null. */
  readonly nullable_changes: Readonly<Record<string, unknown>>;
  readonly rejected_cases: readonly rejected_case[];
}

function without_media_id(record: Readonly<Record<string, unknown>>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(record).filter(([field_name]) => field_name !== MEDIA_FIELD_NAMES.media_id));
}

/** The cases that every media record schema must pass: a valid record, nulls, a missing media id and each rejected change. */
export function describe_media_record_suite(suite: media_record_suite): void {
  const is_record_accepted = (candidate: unknown): boolean => valibot.safeParse(suite.schema, candidate).success;
  describe(suite.suite_name, () => {
    it('accepts a complete strict record', () => {
      expect(is_record_accepted(suite.valid_record)).toBe(true);
    });
    it('accepts null in every nullable field', () => {
      expect(is_record_accepted({ ...suite.valid_record, ...suite.nullable_changes })).toBe(true);
    });
    it('rejects a record without a media id', () => {
      expect(is_record_accepted(without_media_id(suite.valid_record))).toBe(false);
    });
    it.each(suite.rejected_cases)('rejects $description', ({ changes }) => {
      const rejected_candidate = { ...suite.valid_record, ...changes };
      expect(is_record_accepted(rejected_candidate)).toBe(false);
    });
  });
}
