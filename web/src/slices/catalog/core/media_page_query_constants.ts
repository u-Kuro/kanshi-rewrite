import {
  QUERY_VARIANT_LABEL_CURRENT,
  QUERY_VARIANT_LABEL_ESSENTIAL,
  QUERY_VARIANT_LABEL_PREVIOUS_NAMES,
  type accepted_variant_label_list,
} from '../../../kernel';

/** Tried in order: current names, previous names as aliases, essential fields only (architecture.md 17.2). */
export const MEDIA_PAGE_VARIANT_LABELS: accepted_variant_label_list = [
  QUERY_VARIANT_LABEL_CURRENT,
  QUERY_VARIANT_LABEL_PREVIOUS_NAMES,
  QUERY_VARIANT_LABEL_ESSENTIAL,
];

/** For the one-number queries, which ask only for fields that never had another name. */
export const CURRENT_NAMES_ONLY_VARIANT_LABELS: accepted_variant_label_list = [QUERY_VARIANT_LABEL_CURRENT];

/** Version arguments are pinned in the query text on purpose; a newer version is a deliberate bump (architecture.md 17.1 rule 4). */
export const SOURCE_VERSION_ARGUMENT = 'source(version: 3)';
export const STATUS_VERSION_ARGUMENT = 'status(version: 2)';
export const RELATION_TYPE_VERSION_ARGUMENT = 'relationType(version: 3)';
export const PINNED_VERSION_ARGUMENTS = [
  SOURCE_VERSION_ARGUMENT,
  STATUS_VERSION_ARGUMENT,
  RELATION_TYPE_VERSION_ARGUMENT,
] as const;

/** The version pins guard Media fields, so only documents named media_*.graphql are checked for them. */
export const MEDIA_DOCUMENT_FILE_MARKER = '/media_';
