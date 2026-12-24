import { QUERY_VARIANT_LABEL_ESSENTIAL, type query_variant_label } from './anilist_pipeline_constants';
import type { query_variant, query_variant_ladder } from './anilist_pipeline_contract';
import {
  CAPTURE_GROUP_FIRST,
  LINE_BREAK_PATTERN,
  QUERY_DOCUMENT_ERROR_DUPLICATE_VARIANT,
  QUERY_DOCUMENT_ERROR_MISSING_REVISION,
  QUERY_DOCUMENT_ERROR_MISSING_VARIANT,
  QUERY_DOCUMENT_ERROR_UNKNOWN_VARIANT,
  QUERY_REVISION_LINE_PATTERN,
  VARIANT_MARKER_PATTERN,
} from './anilist_query_document_constants';

/** The variant labels one document may hold, in the order the request pipeline tries them. */
export type accepted_variant_label_list = readonly [query_variant_label, ...query_variant_label[]];

export interface query_document {
  /** The number on the first line of the .graphql file, shown in diagnostics and the run report (architecture.md 17.1). */
  readonly query_revision: number;
  /** Tried in order, as the accepted labels were given (architecture.md 17.2). */
  readonly variant_ladder: query_variant_ladder;
}

interface document_parts {
  readonly revision_line: string;
  readonly query_revision: number;
  readonly section_texts: ReadonlyMap<string, string>;
}

function read_query_revision(revision_line: string): number {
  const revision_digits = QUERY_REVISION_LINE_PATTERN.exec(revision_line)?.[CAPTURE_GROUP_FIRST];
  if (revision_digits === undefined) {
    throw new RangeError(QUERY_DOCUMENT_ERROR_MISSING_REVISION);
  }
  return Number(revision_digits);
}

function split_variant_sections(body_lines: readonly string[]): ReadonlyMap<string, string> {
  const section_lines = new Map<string, string[]>();
  let open_section: string[] | undefined;
  for (const body_line of body_lines) {
    const marked_label = VARIANT_MARKER_PATTERN.exec(body_line)?.[CAPTURE_GROUP_FIRST];
    if (marked_label === undefined) {
      open_section?.push(body_line);
      continue;
    }
    if (section_lines.has(marked_label)) {
      throw new RangeError(`${QUERY_DOCUMENT_ERROR_DUPLICATE_VARIANT}${marked_label}`);
    }
    open_section = [];
    section_lines.set(marked_label, open_section);
  }
  return new Map([...section_lines].map(([section_label, lines]) => [section_label, lines.join('\n').trim()] as const));
}

function parse_document(document_text: string): document_parts {
  const [revision_line = '', ...body_lines] = document_text.split(LINE_BREAK_PATTERN);
  return {
    revision_line,
    query_revision: read_query_revision(revision_line),
    section_texts: split_variant_sections(body_lines),
  };
}

function reject_unknown_variants(section_texts: ReadonlyMap<string, string>, known_labels: readonly string[]): void {
  for (const section_label of section_texts.keys()) {
    if (!known_labels.includes(section_label)) {
      throw new RangeError(`${QUERY_DOCUMENT_ERROR_UNKNOWN_VARIANT}${section_label}`);
    }
  }
}

function compose_query_text(parts: document_parts, section_text: string): string {
  return `${parts.revision_line}\n${section_text}`;
}

/** Every variant of one document as a whole query text, whatever its labels, for tools that check all of them. */
export function list_query_variant_texts(document_text: string): ReadonlyMap<string, string> {
  const parts = parse_document(document_text);
  return new Map([...parts.section_texts].map(([variant_label, section_text]) => [variant_label, compose_query_text(parts, section_text)]));
}

function build_variant(parts: document_parts, variant_label: query_variant_label): query_variant {
  const section_text = parts.section_texts.get(variant_label);
  if (section_text === undefined || section_text.length === 0) {
    throw new RangeError(`${QUERY_DOCUMENT_ERROR_MISSING_VARIANT}${variant_label}`);
  }
  return {
    variant_label,
    query_text: compose_query_text(parts, section_text),
    degrades_run: variant_label === QUERY_VARIANT_LABEL_ESSENTIAL,
  };
}

/** Splits one contracts/anilist .graphql document into the ladder the request pipeline tries in order. A malformed document throws: the committed files are tested. */
export function read_query_document(document_text: string, accepted_variant_labels: accepted_variant_label_list): query_document {
  const parts = parse_document(document_text);
  reject_unknown_variants(parts.section_texts, accepted_variant_labels);
  const [first_label, ...later_labels] = accepted_variant_labels;
  return {
    query_revision: parts.query_revision,
    variant_ladder: [build_variant(parts, first_label), ...later_labels.map((later_label) => build_variant(parts, later_label))],
  };
}
