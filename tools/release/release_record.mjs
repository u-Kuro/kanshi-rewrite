const YEAR_DIGIT_COUNT = 4;
const FIELD_DIGIT_COUNT = 2;
const DIGIT_PAD_CHARACTER = '0';
const LABEL_SEPARATOR = '.';
const MONTH_NUMBER_OFFSET = 1;
const RELEASE_NUMBER_STEP = 1;
const FIRST_RELEASE_NUMBER = 1;
const SORTED_RELEASE_RECORD_KEYS = ['release_label', 'release_number'];
const JSON_LINE_END = '\n';

const pad_digits = (value, digit_count) => String(value).padStart(digit_count, DIGIT_PAD_CHARACTER);

const is_plain_object = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

export function format_release_label(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new RangeError('release label needs a valid Date');
  }
  return [
    pad_digits(date.getFullYear(), YEAR_DIGIT_COUNT),
    pad_digits(date.getMonth() + MONTH_NUMBER_OFFSET, FIELD_DIGIT_COUNT),
    pad_digits(date.getDate(), FIELD_DIGIT_COUNT),
    pad_digits(date.getHours(), FIELD_DIGIT_COUNT),
    pad_digits(date.getMinutes(), FIELD_DIGIT_COUNT),
  ].join(LABEL_SEPARATOR);
}

export function assert_release_record(record) {
  if (!is_plain_object(record)) {
    throw new TypeError('release record must be an object');
  }
  if (Object.keys(record).toSorted().join() !== SORTED_RELEASE_RECORD_KEYS.join()) {
    throw new TypeError(`release record must have exactly the keys ${SORTED_RELEASE_RECORD_KEYS.join(', ')}`);
  }
  if (typeof record.release_label !== 'string') {
    throw new TypeError('release_label must be text');
  }
  if (!Number.isSafeInteger(record.release_number) || record.release_number < FIRST_RELEASE_NUMBER) {
    throw new TypeError(`release_number must be a whole number of at least ${String(FIRST_RELEASE_NUMBER)}`);
  }
}

export function next_release_record(previous_record, date) {
  assert_release_record(previous_record);
  const next_number = previous_record.release_number + RELEASE_NUMBER_STEP;
  if (!Number.isSafeInteger(next_number)) {
    throw new RangeError('the next release number would leave the safe integer range');
  }
  return { release_label: format_release_label(date), release_number: next_number };
}

export function parse_release_record_text(text) {
  const record = JSON.parse(text);
  assert_release_record(record);
  return record;
}

export function serialize_release_record(record) {
  assert_release_record(record);
  return `${JSON.stringify(record)}${JSON_LINE_END}`;
}
