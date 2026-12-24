import release_record_text from '../../../contracts/version/release.json?raw';
import { read_release_record } from '../kernel';
import type { backup_release_identity } from '../slices/backup';

const shipped_record = read_release_record(release_record_text);

/** The release that writes a backup, read from the record the release script keeps. */
export const APP_RELEASE_IDENTITY: backup_release_identity = {
  release_label: shipped_record.release_label,
  written_by_release_number: shipped_record.release_number,
};
