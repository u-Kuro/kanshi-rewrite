import {
  QUERY_VARIANT_LABEL_CURRENT,
  QUERY_VARIANT_LABEL_ESSENTIAL,
  QUERY_VARIANT_LABEL_PREVIOUS_NAMES,
} from './anilist_pipeline_constants';
import { read_query_document, type accepted_variant_label_list } from './anilist_query_document';
import {
  QUERY_DOCUMENT_ERROR_DUPLICATE_VARIANT,
  QUERY_DOCUMENT_ERROR_MISSING_REVISION,
  QUERY_DOCUMENT_ERROR_MISSING_VARIANT,
  QUERY_DOCUMENT_ERROR_UNKNOWN_VARIANT,
} from './anilist_query_document_constants';
import { describe, expect, test } from 'vitest';

const small_revision_number = 7;
const small_revision_line = `# query_revision: ${String(small_revision_number)}`;
const open_current = `# variant: ${QUERY_VARIANT_LABEL_CURRENT}`;
const open_previous = `# variant: ${QUERY_VARIANT_LABEL_PREVIOUS_NAMES}`;
const open_essential = `# variant: ${QUERY_VARIANT_LABEL_ESSENTIAL}`;
const three_labels: accepted_variant_label_list = [
  QUERY_VARIANT_LABEL_CURRENT,
  QUERY_VARIANT_LABEL_PREVIOUS_NAMES,
  QUERY_VARIANT_LABEL_ESSENTIAL,
];
const first_two_labels: accepted_variant_label_list = [QUERY_VARIANT_LABEL_CURRENT, QUERY_VARIANT_LABEL_PREVIOUS_NAMES];
const reversed_labels: accepted_variant_label_list = [
  QUERY_VARIANT_LABEL_ESSENTIAL,
  QUERY_VARIANT_LABEL_PREVIOUS_NAMES,
  QUERY_VARIANT_LABEL_CURRENT,
];
const only_current_label: accepted_variant_label_list = [QUERY_VARIANT_LABEL_CURRENT];
const expected_degrade_flags = [false, false, true];

function document_of(...document_lines: readonly string[]): string {
  return document_lines.join('\n');
}

const complete_document = document_of(
  small_revision_line,
  open_current,
  'query One',
  open_previous,
  'query Two',
  open_essential,
  'query Three',
);
const complete_read = read_query_document(complete_document, three_labels);

function labels_of(document_text: string, accepted_labels: accepted_variant_label_list): string[] {
  return read_query_document(document_text, accepted_labels).variant_ladder.map((variant) => variant.variant_label);
}

describe('read_query_document on small documents', () => {
  test('returns the variants in the accepted order, each text led by the revision line', () => {
    expect(complete_read.query_revision).toBe(small_revision_number);
    expect(labels_of(complete_document, three_labels)).toEqual(three_labels);
    expect(complete_read.variant_ladder.map((variant) => variant.query_text)).toEqual(
      ['One', 'Two', 'Three'].map((query_name) => `${small_revision_line}\nquery ${query_name}`),
    );
  });

  test('follows the order of the accepted labels, not the order in the file', () => {
    expect(labels_of(complete_document, reversed_labels)).toEqual(reversed_labels);
  });

  test('allows a ladder of one variant', () => {
    expect(labels_of(document_of(small_revision_line, open_current, 'query One'), only_current_label)).toEqual(
      only_current_label,
    );
  });

  test('only the essential variant degrades a run', () => {
    expect(complete_read.variant_ladder.map((variant) => variant.degrades_run)).toEqual(expected_degrade_flags);
  });

  test('reads Windows line breaks like Unix ones', () => {
    expect(read_query_document(complete_document.replaceAll('\n', '\r\n'), three_labels)).toEqual(complete_read);
  });

  test('rejects a variant outside the accepted labels', () => {
    expect(() => read_query_document(complete_document, first_two_labels)).toThrow(
      `${QUERY_DOCUMENT_ERROR_UNKNOWN_VARIANT}${QUERY_VARIANT_LABEL_ESSENTIAL}`,
    );
  });

  test.each([
    {
      scenario: 'no revision line',
      malformed: document_of(open_current, 'query One', open_previous, 'query Two', open_essential, 'query Three'),
      message: QUERY_DOCUMENT_ERROR_MISSING_REVISION,
    },
    {
      scenario: 'a variant twice',
      malformed: document_of(small_revision_line, open_current, 'query One', open_current, 'query Again'),
      message: `${QUERY_DOCUMENT_ERROR_DUPLICATE_VARIANT}${QUERY_VARIANT_LABEL_CURRENT}`,
    },
    {
      scenario: 'a variant nobody knows',
      malformed: document_of(small_revision_line, '# variant: telepathy', 'query Odd'),
      message: `${QUERY_DOCUMENT_ERROR_UNKNOWN_VARIANT}telepathy`,
    },
    {
      scenario: 'the essential variant left out',
      malformed: document_of(small_revision_line, open_current, 'query One', open_previous, 'query Two'),
      message: `${QUERY_DOCUMENT_ERROR_MISSING_VARIANT}${QUERY_VARIANT_LABEL_ESSENTIAL}`,
    },
    {
      scenario: 'a variant without text',
      malformed: document_of(small_revision_line, open_current, open_previous, 'query Two', open_essential, 'query Three'),
      message: `${QUERY_DOCUMENT_ERROR_MISSING_VARIANT}${QUERY_VARIANT_LABEL_CURRENT}`,
    },
  ])('throws for $scenario', ({ malformed, message }) => {
    expect(() => read_query_document(malformed, three_labels)).toThrow(message);
  });
});
