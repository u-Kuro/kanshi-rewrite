import { CONTAINER_KIND_BACKUP, write_container_lines } from '../../../kernel';
import type { container_manifest_line, container_record_line, release_label, release_number } from '../../../kernel';
import { BACKUP_FORMAT_VERSION, BACKUP_RECORD_KINDS } from './backup_record_kinds';
import type { backup_record_kind } from './backup_record_kinds';
import type { backup_snapshot } from './backup_snapshot';

/** Which release wrote the backup. The app supplies it, because a slice never imports the app. */
export interface backup_release_identity {
  readonly release_label: release_label;
  readonly written_by_release_number: release_number;
}

type backup_section = readonly [backup_record_kind, readonly unknown[]];

function list_backup_sections(snapshot_to_write: backup_snapshot): readonly backup_section[] {
  return [
    [BACKUP_RECORD_KINDS.category, snapshot_to_write.categories],
    [BACKUP_RECORD_KINDS.custom_dislike, snapshot_to_write.custom_dislikes],
    [BACKUP_RECORD_KINDS.feature_selection, snapshot_to_write.feature_selections],
    [BACKUP_RECORD_KINDS.setting, snapshot_to_write.settings],
  ];
}

function list_record_lines(backup_sections: readonly backup_section[]): container_record_line[] {
  return backup_sections.flatMap(([section_kind, section_records]) =>
    section_records.map((section_record) => ({ record_kind: section_kind, record: section_record })),
  );
}

/** The backup file as text lines: the manifest with a count for every kind (zero included), then one line per record. The generator throws at its end if a count is wrong. */
export function* write_backup_lines(snapshot_to_write: backup_snapshot, release_identity: backup_release_identity): Generator<string, void, undefined> {
  const backup_sections = list_backup_sections(snapshot_to_write);
  const backup_manifest: container_manifest_line = {
    kind: CONTAINER_KIND_BACKUP,
    format_version: BACKUP_FORMAT_VERSION,
    release_label: release_identity.release_label,
    written_by_release_number: release_identity.written_by_release_number,
    record_counts: Object.fromEntries(backup_sections.map(([section_kind, section_records]) => [section_kind, section_records.length])),
  };
  yield* write_container_lines(backup_manifest, list_record_lines(backup_sections));
}
