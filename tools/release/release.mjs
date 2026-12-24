import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { write_next_release_record } from './release_file.mjs';
import { assert_release_identity } from './release_identity.mjs';

const RELEASE_RECORD_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'contracts', 'version', 'release.json');

try {
  await assert_release_identity();
  const next_record = write_next_release_record(RELEASE_RECORD_PATH, new Date());
  console.log(`release ${String(next_record.release_number)} labelled ${next_record.release_label}`);
} catch (error) {
  console.error(`release failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
