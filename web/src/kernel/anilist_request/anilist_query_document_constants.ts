/** The first line of every contracts/anilist/*.graphql file (architecture.md 17.1 rule 3). */
export const QUERY_REVISION_LINE_PATTERN = /^# query_revision: ([1-9]\d*)$/;
/** A line such as "# variant: essential" opens the query text of one variant inside a .graphql file. */
export const VARIANT_MARKER_PATTERN = /^# variant: (\w+)$/;
export const LINE_BREAK_PATTERN = /\r?\n/;
export const CAPTURE_GROUP_FIRST = 1;

export const QUERY_DOCUMENT_ERROR_MISSING_REVISION = 'The query document must start with a query_revision line.';
export const QUERY_DOCUMENT_ERROR_UNKNOWN_VARIANT = 'The query document has an unknown variant: ';
export const QUERY_DOCUMENT_ERROR_DUPLICATE_VARIANT = 'The query document has a variant twice: ';
export const QUERY_DOCUMENT_ERROR_MISSING_VARIANT = 'The query document has no text for the variant: ';
