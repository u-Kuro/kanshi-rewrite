import { describe, expect, test } from 'vitest';
import releaseRecordText from '../../../../contracts/version/release.json?raw';
import * as valibot from 'valibot';
import { release_record_schema } from './release_record';

const VALID_RELEASE_LABEL = '2026.12.18.12.45';
const MALFORMED_RELEASE_LABEL = '2026-12-18 12:45';
const FIRST_RELEASE_NUMBER = 1;
const ZERO_RELEASE_NUMBER = 0;
const FRACTIONAL_RELEASE_NUMBER = 1.5;
const UNKNOWN_CHANNEL = 'beta';

type invalid_record_case = { readonly label: string; readonly record: unknown };

const INVALID_RECORD_CASES: readonly invalid_record_case[] = [
  {
    label: 'a label written with dashes is rejected',
    record: { release_label: MALFORMED_RELEASE_LABEL, release_number: FIRST_RELEASE_NUMBER },
  },
  {
    label: 'release number zero is rejected',
    record: { release_label: VALID_RELEASE_LABEL, release_number: ZERO_RELEASE_NUMBER },
  },
  {
    label: 'a fractional release number is rejected',
    record: { release_label: VALID_RELEASE_LABEL, release_number: FRACTIONAL_RELEASE_NUMBER },
  },
  {
    label: 'an unknown key is rejected',
    record: { release_label: VALID_RELEASE_LABEL, release_number: FIRST_RELEASE_NUMBER, channel: UNKNOWN_CHANNEL },
  },
];

describe('release_record_schema', () => {
  test('the committed contracts/version/release.json parses', () => {
    const parsed_json: unknown = JSON.parse(releaseRecordText);
    const committed_record = valibot.parse(release_record_schema, parsed_json);
    expect(committed_record.release_number).toBeGreaterThanOrEqual(FIRST_RELEASE_NUMBER);
  });

  test.each(INVALID_RECORD_CASES)('$label', ({ record }) => {
    expect(valibot.safeParse(release_record_schema, record).success).toBe(false);
  });
});
