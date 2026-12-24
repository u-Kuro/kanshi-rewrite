import { CONTAINER_FAILURE_REASONS, container_format_error } from '../../../kernel';
import type { label_key } from '../../../kernel';
import { BACKUP_IMPORT_FAILURE_REASONS, backup_import_error } from './backup_import_error';
import type { backup_import_failure_reason } from './backup_import_error';

type container_failure_reason = container_format_error['reason'];

/** The wording of every way Back Up Data or Restore Backup can fail; several reasons share one wording. */
export const BACKUP_FAILURE_LABELS = {
  not_a_backup: 'backup_failure_not_a_backup',
  damaged: 'backup_failure_damaged',
  incomplete: 'backup_failure_incomplete',
  newer_version: 'backup_failure_newer_version',
  unknown_records: 'backup_failure_unknown_records',
  repeated_item: 'backup_failure_repeated_item',
  too_few_categories: 'backup_failure_too_few_categories',
  unexpected: 'backup_failure_unexpected',
  save_failed: 'backup_save_failed',
} as const satisfies Readonly<Record<string, label_key>>;

const IMPORT_FAILURE_LABEL_KEYS: Readonly<Record<backup_import_failure_reason, label_key>> = {
  [BACKUP_IMPORT_FAILURE_REASONS.wrong_container_kind]: BACKUP_FAILURE_LABELS.not_a_backup,
  [BACKUP_IMPORT_FAILURE_REASONS.unknown_record_kind]: BACKUP_FAILURE_LABELS.unknown_records,
  [BACKUP_IMPORT_FAILURE_REASONS.invalid_records]: BACKUP_FAILURE_LABELS.damaged,
  [BACKUP_IMPORT_FAILURE_REASONS.repeated_key]: BACKUP_FAILURE_LABELS.repeated_item,
  [BACKUP_IMPORT_FAILURE_REASONS.too_few_categories]: BACKUP_FAILURE_LABELS.too_few_categories,
};

const CONTAINER_FAILURE_LABEL_KEYS: Readonly<Record<container_failure_reason, label_key>> = {
  [CONTAINER_FAILURE_REASONS.empty_container]: BACKUP_FAILURE_LABELS.incomplete,
  [CONTAINER_FAILURE_REASONS.invalid_encoding]: BACKUP_FAILURE_LABELS.damaged,
  [CONTAINER_FAILURE_REASONS.invalid_manifest]: BACKUP_FAILURE_LABELS.damaged,
  [CONTAINER_FAILURE_REASONS.unknown_kind]: BACKUP_FAILURE_LABELS.not_a_backup,
  [CONTAINER_FAILURE_REASONS.unsupported_format_version]: BACKUP_FAILURE_LABELS.newer_version,
  [CONTAINER_FAILURE_REASONS.invalid_record_line]: BACKUP_FAILURE_LABELS.damaged,
  [CONTAINER_FAILURE_REASONS.count_mismatch]: BACKUP_FAILURE_LABELS.incomplete,
  [CONTAINER_FAILURE_REASONS.not_gzip]: BACKUP_FAILURE_LABELS.not_a_backup,
  [CONTAINER_FAILURE_REASONS.corrupt_gzip]: BACKUP_FAILURE_LABELS.damaged,
  [CONTAINER_FAILURE_REASONS.wrong_kind]: BACKUP_FAILURE_LABELS.not_a_backup,
  [CONTAINER_FAILURE_REASONS.missing_records]: BACKUP_FAILURE_LABELS.incomplete,
};

/** The label that tells the person why a backup import failed: one per import reason, one per container reason, one for anything else. */
export function pick_backup_failure_label(thrown_error: unknown): label_key {
  if (thrown_error instanceof backup_import_error) {
    return IMPORT_FAILURE_LABEL_KEYS[thrown_error.failure.reason];
  }
  if (thrown_error instanceof container_format_error) {
    return CONTAINER_FAILURE_LABEL_KEYS[thrown_error.reason];
  }
  return BACKUP_FAILURE_LABELS.unexpected;
}
