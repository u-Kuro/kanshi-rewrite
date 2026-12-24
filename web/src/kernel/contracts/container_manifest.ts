import * as valibot from 'valibot';
import { CONTAINER_KINDS, SUPPORTED_CONTAINER_FORMAT_VERSIONS } from './contract_constants';
import {
  format_version_schema,
  non_empty_string_schema,
  record_count_schema,
  release_label_schema,
  release_number_schema,
} from './contract_primitives';

// Loose header: reads kind, formatVersion and writtenByReleaseNumber from any container, even an unknown or newer one,
// so the importer can refuse it with a message that names the release that wrote it.
export const container_header_schema = valibot.looseObject({
  kind: valibot.string(),
  format_version: format_version_schema,
  written_by_release_number: release_number_schema,
});
export type container_header = valibot.InferOutput<typeof container_header_schema>;

// Strict manifest line (line 1 of every exchange container): only supported kinds and format versions pass.
export const container_manifest_line_schema = valibot.strictObject({
  kind: valibot.picklist(CONTAINER_KINDS),
  format_version: valibot.picklist(SUPPORTED_CONTAINER_FORMAT_VERSIONS),
  release_label: release_label_schema,
  written_by_release_number: release_number_schema,
  record_counts: valibot.record(non_empty_string_schema, record_count_schema),
  query_revision: valibot.optional(record_count_schema),
});
export type container_manifest_line = valibot.InferOutput<typeof container_manifest_line_schema>;
