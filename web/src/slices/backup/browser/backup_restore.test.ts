import { create_memory_key_value_storage } from '../../../kernel/storage/storage_test_support';
import 'fake-indexeddb/auto';
import { COLOR_SCHEME_VALUES, read_first_paint_cache } from '../../settings';
import { describe, expect, it } from 'vitest';
import { validate_backup_lines } from '../core/backup_import_validation';
import { write_backup_lines } from '../core/backup_lines';
import type { backup_snapshot } from '../core/backup_snapshot';
import { restore_backup_snapshot } from './backup_restore';
import { read_backup_snapshot } from './backup_snapshot_reader';
import { as_utf8_lines, open_backup_test_database, SEEDED_SNAPSHOT, TEST_RELEASE_IDENTITY } from './backup_test_support';

const SEEDED_FIRST_CATEGORY = SEEDED_SNAPSHOT.categories.slice(0, 1);

// The categories set repeats one category_id, which its owning slice refuses; the other three sets differ from the seeded ones, so an abort that missed them would show.
const REFUSED_SNAPSHOT: backup_snapshot = {
  categories: [...SEEDED_FIRST_CATEGORY, ...SEEDED_FIRST_CATEGORY],
  custom_dislikes: [],
  feature_selections: [],
  settings: [],
};

describe('backup restore', () => {
  it('restores an exported and validated backup into an empty database with every record equal', async () => {
    const source_database = await open_backup_test_database();
    await restore_backup_snapshot(source_database, SEEDED_SNAPSHOT, create_memory_key_value_storage());
    const exported_lines = write_backup_lines(await read_backup_snapshot(source_database), TEST_RELEASE_IDENTITY);
    const validated_import = await validate_backup_lines(as_utf8_lines(exported_lines));
    const target_database = await open_backup_test_database();
    await restore_backup_snapshot(target_database, validated_import.backup_to_restore, create_memory_key_value_storage());
    expect(await read_backup_snapshot(target_database)).toEqual(SEEDED_SNAPSHOT);
  });

  it('changes nothing in any of the four stores or in the cache when one set is refused', async () => {
    const restored_database = await open_backup_test_database();
    await restore_backup_snapshot(restored_database, SEEDED_SNAPSHOT, create_memory_key_value_storage());
    const untouched_storage = create_memory_key_value_storage();
    await expect(restore_backup_snapshot(restored_database, REFUSED_SNAPSHOT, untouched_storage)).rejects.toThrow();
    expect(await read_backup_snapshot(restored_database)).toEqual(SEEDED_SNAPSHOT);
    expect(read_first_paint_cache(untouched_storage)).toBeUndefined();
  });

  it('refreshes the first paint cache from the restored settings after the commit', async () => {
    const fresh_database = await open_backup_test_database();
    const refreshed_storage = create_memory_key_value_storage();
    await restore_backup_snapshot(fresh_database, SEEDED_SNAPSHOT, refreshed_storage);
    expect(read_first_paint_cache(refreshed_storage)?.color_scheme).toBe(COLOR_SCHEME_VALUES.dark);
  });
});
