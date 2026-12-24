import { create_memory_key_value_storage } from '../../../kernel/storage/storage_test_support';
import 'fake-indexeddb/auto';
import { CONTAINER_KIND_BACKUP, create_gzip_byte_stream, open_container, read_gzip_byte_chunks, split_utf8_lines } from '../../../kernel';
import type { container_record_line } from '../../../kernel';
import { describe, expect, it } from 'vitest';
import { write_backup_lines } from '../core/backup_lines';
import { BACKUP_RECORD_KINDS } from '../core/backup_record_kinds';
import { read_backup_snapshot } from './backup_snapshot_reader';
import { restore_backup_snapshot } from './backup_restore';
import {
  SEEDED_SNAPSHOT,
  TEST_RELEASE_IDENTITY,
  open_backup_test_database,
  as_utf8_lines,
  SEEDED_CATEGORIES,
  SEEDED_CUSTOM_DISLIKES,
  SEEDED_FEATURE_SELECTIONS,
  SEEDED_SETTINGS,
} from './backup_test_support';

const SEEDED_RECORD_COUNTS = {
  [BACKUP_RECORD_KINDS.category]: SEEDED_CATEGORIES.length,
  [BACKUP_RECORD_KINDS.custom_dislike]: SEEDED_CUSTOM_DISLIKES.length,
  [BACKUP_RECORD_KINDS.feature_selection]: SEEDED_FEATURE_SELECTIONS.length,
  [BACKUP_RECORD_KINDS.setting]: SEEDED_SETTINGS.length,
};
const EMPTY_RECORD_COUNTS = {
  [BACKUP_RECORD_KINDS.category]: 0,
  [BACKUP_RECORD_KINDS.custom_dislike]: 0,
  [BACKUP_RECORD_KINDS.feature_selection]: 0,
  [BACKUP_RECORD_KINDS.setting]: 0,
};

function tag_records(tagged_kind: string, tagged_records: readonly unknown[]): container_record_line[] {
  return tagged_records.map((tagged_record) => ({ record_kind: tagged_kind, record: tagged_record }));
}

const SEEDED_RECORD_LINES = [
  ...tag_records(BACKUP_RECORD_KINDS.category, SEEDED_CATEGORIES),
  ...tag_records(BACKUP_RECORD_KINDS.custom_dislike, SEEDED_CUSTOM_DISLIKES),
  ...tag_records(BACKUP_RECORD_KINDS.feature_selection, SEEDED_FEATURE_SELECTIONS),
  ...tag_records(BACKUP_RECORD_KINDS.setting, SEEDED_SETTINGS),
];

function seed_backup_stores(seeded_database: IDBDatabase): Promise<void> {
  return restore_backup_snapshot(seeded_database, SEEDED_SNAPSHOT, create_memory_key_value_storage());
}

async function read_back_container(container_lines: AsyncIterable<string>) {
  const opened_backup = await open_container(container_lines);
  const read_back_records: container_record_line[] = [];
  for await (const read_back_record of opened_backup.records) {
    read_back_records.push(read_back_record);
  }
  return { manifest: opened_backup.manifest, read_back_records };
}

interface line_transport {
  readonly label: string;
  readonly to_lines: (exported_lines: Iterable<string>) => AsyncIterable<string>;
}

const LINE_TRANSPORTS: readonly line_transport[] = [
  { label: 'plain lines', to_lines: as_utf8_lines },
  { label: 'gzip bytes', to_lines: (exported_lines) => split_utf8_lines(read_gzip_byte_chunks(create_gzip_byte_stream(exported_lines))) },
];

describe('backup export', () => {
  it.each(LINE_TRANSPORTS)('reads back every seeded record with matching counts through $label', async (chosen_transport) => {
    const exporting_database = await open_backup_test_database();
    await seed_backup_stores(exporting_database);
    const exported_lines = write_backup_lines(await read_backup_snapshot(exporting_database), TEST_RELEASE_IDENTITY);
    const read_back = await read_back_container(chosen_transport.to_lines(exported_lines));
    expect(read_back.manifest.kind).toBe(CONTAINER_KIND_BACKUP);
    expect(read_back.manifest.record_counts).toEqual(SEEDED_RECORD_COUNTS);
    expect(read_back.read_back_records).toEqual(SEEDED_RECORD_LINES);
  });

  it('exports empty stores as a backup with a zero count for every kind', async () => {
    const empty_database = await open_backup_test_database();
    const read_back = await read_back_container(as_utf8_lines(write_backup_lines(await read_backup_snapshot(empty_database), TEST_RELEASE_IDENTITY)));
    expect(read_back.manifest.record_counts).toEqual(EMPTY_RECORD_COUNTS);
    expect(read_back.read_back_records).toEqual([]);
  });
});
