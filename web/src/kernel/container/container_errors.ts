export const CONTAINER_FAILURE_REASONS = {
  empty_container: 'empty-container',
  invalid_encoding: 'invalid-encoding',
  invalid_manifest: 'invalid-manifest',
  unknown_kind: 'unknown-kind',
  unsupported_format_version: 'unsupported-format-version',
  invalid_record_line: 'invalid-record-line',
  count_mismatch: 'count-mismatch',
  not_gzip: 'not-gzip',
  corrupt_gzip: 'corrupt-gzip',
  wrong_kind: 'wrong-kind',
  missing_records: 'missing-records',
} as const;

export type container_failure_reason = (typeof CONTAINER_FAILURE_REASONS)[keyof typeof CONTAINER_FAILURE_REASONS];

const CONTAINER_ERROR_NAME = 'ContainerFormatError';

export class container_format_error extends Error {
  readonly reason: container_failure_reason;
  readonly written_by_release_number: number | undefined;

  constructor(reason: container_failure_reason, message: string, written_by_release_number?: number) {
    super(message);
    this.name = CONTAINER_ERROR_NAME;
    this.reason = reason;
    this.written_by_release_number = written_by_release_number;
  }
}

export function parse_json_text(json_text: string, failure_reason: container_failure_reason): unknown {
  try {
    return JSON.parse(json_text);
  } catch {
    throw new container_format_error(failure_reason, 'a container line is not valid JSON');
  }
}
