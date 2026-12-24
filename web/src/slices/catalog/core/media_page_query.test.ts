import { describe, expect, test } from 'vitest';
import {
  LINE_BREAK_PATTERN,
  QUERY_REVISION_LINE_PATTERN,
  QUERY_VARIANT_LABEL_CURRENT,
  QUERY_VARIANT_LABEL_ESSENTIAL,
  QUERY_VARIANT_LABEL_PREVIOUS_NAMES,
  type query_variant,
} from '../../../kernel';
import { build_media_page_query, MEDIA_PAGE_QUERY, type media_page_query } from './media_page_query';
import { MEDIA_DOCUMENT_FILE_MARKER, PINNED_VERSION_ARGUMENTS } from './media_page_query_constants';

const small_revision_line = '# query_revision: 7';

const committed_documents = import.meta.glob('../../../../../contracts/anilist/*.graphql', {
  eager: true,
  query: '?raw',
  import: 'default',
});

const committed_texts: readonly (readonly [string, string])[] = Object.entries(committed_documents).flatMap(
  ([document_path, document_value]) => (typeof document_value === 'string' ? [[document_path, document_value] as const] : []),
);

const media_document_texts = committed_texts.filter(([document_path]) => document_path.includes(MEDIA_DOCUMENT_FILE_MARKER));

function variant_text(variant_label: string): string {
  return MEDIA_PAGE_QUERY.variant_ladder.find((variant) => variant.variant_label === variant_label)?.query_text ?? '';
}

const expected_label_order = [
  QUERY_VARIANT_LABEL_CURRENT,
  QUERY_VARIANT_LABEL_PREVIOUS_NAMES,
  QUERY_VARIANT_LABEL_ESSENTIAL,
];
const expected_degrade_flags = [false, false, true];

function ladder_column<column extends keyof query_variant>(
  built_query: media_page_query,
  column_name: column,
): query_variant[column][] {
  return built_query.variant_ladder.map((variant) => variant[column_name]);
}

function unpinned_field_lines(document_text: string): string[] {
  const trimmed_lines = document_text.split(LINE_BREAK_PATTERN).map((document_line) => document_line.trim());
  return PINNED_VERSION_ARGUMENTS.flatMap((pinned_text) => {
    const field_pattern = new RegExp(`^${pinned_text.slice(0, pinned_text.indexOf('('))}\\b`);
    return trimmed_lines.filter((trimmed_line) => field_pattern.test(trimmed_line) && !trimmed_line.startsWith(pinned_text));
  });
}

describe('build_media_page_query on a small document', () => {
  test('returns the three variants in ladder order, each text led by the revision line', () => {
    const small_document = [
      small_revision_line,
      ...expected_label_order.flatMap((variant_label) => [`# variant: ${variant_label}`, `query ${variant_label}`]),
    ].join('\n');
    const built_query = build_media_page_query(small_document);
    expect(ladder_column(built_query, 'variant_label')).toEqual(expected_label_order);
    expect(ladder_column(built_query, 'query_text')).toEqual(
      expected_label_order.map((variant_label) => `${small_revision_line}\nquery ${variant_label}`),
    );
  });
});

describe('the committed media_page.graphql', () => {
  test('exposes a positive revision and the three variants in ladder order', () => {
    expect(MEDIA_PAGE_QUERY.query_revision).toBeGreaterThan(0);
    expect(ladder_column(MEDIA_PAGE_QUERY, 'variant_label')).toStrictEqual(expected_label_order);
  });

  test('every variant text carries the revision line', () => {
    const committed_revision_line = `# query_revision: ${String(MEDIA_PAGE_QUERY.query_revision)}`;
    expect(MEDIA_PAGE_QUERY.variant_ladder.every((variant) => variant.query_text.startsWith(committed_revision_line))).toBe(
      true,
    );
  });

  test('the committed query degrades a run only on its essential variant', () => {
    expect(ladder_column(MEDIA_PAGE_QUERY, 'degrades_run')).toStrictEqual(expected_degrade_flags);
  });

  test('the previous names variant aliases the deprecated score name, the others never ask it', () => {
    expect(variant_text(QUERY_VARIANT_LABEL_PREVIOUS_NAMES)).toContain('weightedScore: averageScore');
    expect(variant_text(QUERY_VARIANT_LABEL_CURRENT)).not.toContain('averageScore');
    expect(variant_text(QUERY_VARIANT_LABEL_ESSENTIAL)).not.toContain('Score');
  });

  test.each([QUERY_VARIANT_LABEL_CURRENT, QUERY_VARIANT_LABEL_PREVIOUS_NAMES])(
    'the %s variant asks all three versioned fields with their pinned arguments',
    (label_under_test) => {
      const text_under_test = variant_text(label_under_test);
      expect(PINNED_VERSION_ARGUMENTS.filter((pinned_text) => !text_under_test.includes(pinned_text))).toEqual([]);
    },
  );

  test('the essential variant leaves the source out', () => {
    expect(variant_text(QUERY_VARIANT_LABEL_ESSENTIAL)).not.toMatch(/^\s*source\b/m);
  });
});

describe('T10 query pinning over every committed .graphql file', () => {
  test('there is at least one file', () => {
    expect(committed_texts.length).toBeGreaterThan(0);
  });

  test('the media page document is among the media documents', () => {
    expect(media_document_texts.length).toBeGreaterThan(0);
  });

  test.each(committed_texts)('%s starts with the query_revision line', (document_path, document_text) => {
    expect({ document_path, first_line_ok: QUERY_REVISION_LINE_PATTERN.test(document_text.split(LINE_BREAK_PATTERN)[0] ?? '') }).toEqual({
      document_path,
      first_line_ok: true,
    });
  });

  test.each(media_document_texts)('%s never asks a versioned field without its pinned argument', (document_path, document_text) => {
    expect({ document_path, unpinned: unpinned_field_lines(document_text) }).toEqual({ document_path, unpinned: [] });
  });
});
