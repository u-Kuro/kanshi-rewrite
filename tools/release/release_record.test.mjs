import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { format_release_label, next_release_record, parse_release_record_text, serialize_release_record } from './release_record.mjs';

const FIXED_DATE = new Date(2026, 11, 18, 12, 45);
const FIXED_LABEL = '2026.12.18.12.45';
const COMMITTED_RECORD_TEXT = '{"release_label":"2026.12.18.12.45","release_number":1}\n';
const PREVIOUS_NUMBER = 41;
const NEXT_NUMBER = 42;
const EARLIER_LABEL = '2020.01.01.00.00';
const LATER_LABEL = '2099.12.31.23.59';

const LABEL_CASES = [
  { name: 'pads month, day, hour and minute to two digits', date: new Date(2027, 0, 2, 3, 4), expected_label: '2027.01.02.03.04' },
  { name: 'keeps the last minute of the year', date: new Date(2026, 11, 31, 23, 59), expected_label: '2026.12.31.23.59' },
  { name: 'writes midnight as 00.00', date: new Date(2026, 5, 7, 0, 0), expected_label: '2026.06.07.00.00' },
];

const INVALID_PREVIOUS_RECORDS = [
  { name: 'null', record: null },
  { name: 'a string', record: 'text' },
  { name: 'an array', record: [] },
  { name: 'release number zero', record: { release_label: FIXED_LABEL, release_number: 0 } },
  { name: 'a fractional release number', record: { release_label: FIXED_LABEL, release_number: 1.5 } },
  { name: 'a release number written as text', record: { release_label: FIXED_LABEL, release_number: '1' } },
  { name: 'a missing label', record: { release_number: 1 } },
  { name: 'a label that is not text', record: { release_label: 7, release_number: 1 } },
  { name: 'an unknown key', record: { release_label: FIXED_LABEL, release_number: 1, channel: 'beta' } },
];

describe('format_release_label', () => {
  for (const { name, date, expected_label } of LABEL_CASES) {
    test(name, () => {
      assert.equal(format_release_label(date), expected_label);
    });
  }

  test('an invalid date is rejected', () => {
    assert.throws(() => format_release_label(new Date(Number.NaN)), RangeError);
  });
});

describe('next_release_record', () => {
  test('adds one to the number, takes the label from the date and leaves the previous record unchanged', () => {
    const previous_record = Object.freeze({ release_label: EARLIER_LABEL, release_number: PREVIOUS_NUMBER });
    assert.deepEqual(next_release_record(previous_record, FIXED_DATE), { release_label: FIXED_LABEL, release_number: NEXT_NUMBER });
  });

  test('the previous label never decides the next number', () => {
    const after_earlier = next_release_record({ release_label: EARLIER_LABEL, release_number: PREVIOUS_NUMBER }, FIXED_DATE);
    const after_later = next_release_record({ release_label: LATER_LABEL, release_number: PREVIOUS_NUMBER }, FIXED_DATE);
    assert.deepEqual(after_earlier, after_later);
  });

  test('the last safe release number cannot be followed', () => {
    const last_record = { release_label: FIXED_LABEL, release_number: Number.MAX_SAFE_INTEGER };
    assert.throws(() => next_release_record(last_record, FIXED_DATE), RangeError);
  });

  for (const { name, record } of INVALID_PREVIOUS_RECORDS) {
    test(`rejects ${name} as the previous record`, () => {
      assert.throws(() => next_release_record(record, FIXED_DATE), TypeError);
    });
  }
});

describe('parse_release_record_text and serialize_release_record', () => {
  test('the committed text round trips unchanged', () => {
    assert.equal(serialize_release_record(parse_release_record_text(COMMITTED_RECORD_TEXT)), COMMITTED_RECORD_TEXT);
  });

  test('text that is not JSON is rejected', () => {
    assert.throws(() => parse_release_record_text('not json'), SyntaxError);
  });
});
