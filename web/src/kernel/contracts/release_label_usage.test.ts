import { describe, expect, test } from 'vitest';
import * as valibot from 'valibot';

// Policy map row 3 (D10): only release numbers decide newer or older, so no source file may order labels.
const source_texts = import.meta.glob('../../**/*.ts', { eager: true, import: 'default', query: '?raw' });
const OWN_FILE_NAME = 'release_label_usage.test.ts';
const FIRST_LINE_NUMBER = 1;
const LABEL_ORDERING_PATTERN =
  /releaseLabel\s*(?<![=-])[<>]=?|(?<![=-])[<>]=?\s*[\w.]*releaseLabel|releaseLabel.*(localeCompare|\.sort\()|(localeCompare|\.sort\().*releaseLabel/;

const find_ordered_label_lines = (source_text: string): readonly number[] =>
  source_text
    .split('\n')
    .flatMap((source_line, line_index) => (LABEL_ORDERING_PATTERN.test(source_line) ? [line_index + FIRST_LINE_NUMBER] : []));

const ORDERING_SAMPLES: readonly string[] = [
  'const isNewer = next.releaseLabel > current.releaseLabel;',
  'labels.sort((left, right) => left.releaseLabel.localeCompare(right.releaseLabel));',
  'if (earliestAllowed <= installed.releaseLabel) { return true; }',
];
const PLAIN_USE_SAMPLES: readonly string[] = [
  'const shownLabel = record.releaseLabel;',
  'const labelOf = (record: Release) => record.releaseLabel;',
  'const isNewer = next.releaseNumber > current.releaseNumber;',
];

describe('release label usage', () => {
  test.each(ORDERING_SAMPLES)('the scan detects: %s', (ordering_sample) => {
    expect(find_ordered_label_lines(ordering_sample)).not.toEqual([]);
  });

  test.each(PLAIN_USE_SAMPLES)('the scan allows: %s', (plain_sample) => {
    expect(find_ordered_label_lines(plain_sample)).toEqual([]);
  });

  test('no source file orders or compares release labels', () => {
    const scanned_sources = Object.entries(source_texts).filter(([source_path]) => !source_path.endsWith(OWN_FILE_NAME));
    const offending_paths = scanned_sources
      .filter(([, source_text]) => find_ordered_label_lines(valibot.parse(valibot.string(), source_text)).length > 0)
      .map(([source_path]) => source_path);
    expect(scanned_sources.length).toBeGreaterThan(0);
    expect(offending_paths).toEqual([]);
  });
});
