// Why pass 1 of a backup import refused a file. The container reader has its own error for a broken container; this one is for a container that is intact but not a backup this app can restore.
export const BACKUP_IMPORT_FAILURE_REASONS = {
  wrong_container_kind: 'wrong-container-kind',
  unknown_record_kind: 'unknown-record-kind',
  invalid_records: 'invalid-records',
  repeated_key: 'repeated-key',
  too_few_categories: 'too-few-categories',
} as const;

export type backup_import_failure_reason = (typeof BACKUP_IMPORT_FAILURE_REASONS)[keyof typeof BACKUP_IMPORT_FAILURE_REASONS];

export interface backup_import_failure {
  readonly reason: backup_import_failure_reason;
  readonly detail: string;
  readonly record_kind?: string;
}

const BACKUP_IMPORT_ERROR_NAME = 'BackupImportError';

export class backup_import_error extends Error {
  readonly failure: backup_import_failure;

  constructor(import_failure: backup_import_failure) {
    super(import_failure.detail);
    this.name = BACKUP_IMPORT_ERROR_NAME;
    this.failure = import_failure;
  }
}
