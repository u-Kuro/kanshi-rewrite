import { create_gzip_byte_stream, INPUT_ELEMENT_NAME, read_gzip_byte_chunks, split_utf8_lines } from '../kernel';
import { BACKUP_FILE_EXTENSION, BACKUP_FILE_NAME_STEM } from './home_constants';

/** Downloads the backup as one gzip file. Nothing is offered unless every line was written. */
export async function download_backup_lines(backup_lines: Iterable<string>): Promise<void> {
  const backup_blob = await new Response(create_gzip_byte_stream(backup_lines)).blob();
  const download_link = document.createElement('a');
  download_link.href = URL.createObjectURL(backup_blob);
  download_link.download = `${BACKUP_FILE_NAME_STEM}${BACKUP_FILE_EXTENSION}`;
  download_link.click();
  // Freed in a later task, so that the browser has taken the file over.
  setTimeout(() => {
    URL.revokeObjectURL(download_link.href);
  });
}

const FILE_INPUT_TYPE = 'file';

/** Opens the file chooser of the browser; undefined when the person closes it without a file. */
export function choose_backup_lines(): Promise<AsyncIterable<string> | undefined> {
  const file_input = document.createElement(INPUT_ELEMENT_NAME);
  file_input.type = FILE_INPUT_TYPE;
  file_input.accept = BACKUP_FILE_EXTENSION;
  return new Promise((settle) => {
    file_input.addEventListener('change', () => {
      const chosen_file = file_input.files?.[0];
      settle(chosen_file === undefined ? undefined : split_utf8_lines(read_gzip_byte_chunks(chosen_file.stream())));
    });
    file_input.addEventListener('cancel', () => {
      settle(undefined);
    });
    file_input.click();
  });
}
