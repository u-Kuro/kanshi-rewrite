import { describe, expect, it } from 'vitest';
import { CONTAINER_FAILURE_REASONS, container_format_error, LABEL_TEXTS } from '../../../kernel';
import { BACKUP_FAILURE_LABELS, pick_backup_failure_label } from './backup_failure_label_keys';
import { BACKUP_IMPORT_FAILURE_REASONS, backup_import_error } from './backup_import_error';

const FAILURE_DETAIL = 'detail written for the test';

function expect_specific_label_with_text(thrown_error: unknown): void {
  const picked_label = pick_backup_failure_label(thrown_error);
  expect(picked_label).not.toBe(BACKUP_FAILURE_LABELS.unexpected);
  expect(LABEL_TEXTS[picked_label]).not.toBe('');
}

describe('pick_backup_failure_label', () => {
  it.each(Object.values(BACKUP_IMPORT_FAILURE_REASONS))('gives the import failure %s its own label', (import_reason) => {
    expect_specific_label_with_text(new backup_import_error({ reason: import_reason, detail: FAILURE_DETAIL }));
  });

  it.each(Object.values(CONTAINER_FAILURE_REASONS))('gives the container failure %s its own label', (container_reason) => {
    expect_specific_label_with_text(new container_format_error(container_reason, FAILURE_DETAIL));
  });

  it('gives any other error the unexpected label', () => {
    expect(pick_backup_failure_label(new Error(FAILURE_DETAIL))).toBe(BACKUP_FAILURE_LABELS.unexpected);
  });
});
