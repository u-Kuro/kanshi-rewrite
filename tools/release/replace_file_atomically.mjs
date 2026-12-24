import { closeSync, fsyncSync, openSync, renameSync, rmSync, writeSync } from 'node:fs';

const TEMPORARY_FILE_SUFFIX = '.tmp';
const WRITE_FLAGS = 'w';

function write_and_sync(file_path, text) {
  const handle = openSync(file_path, WRITE_FLAGS);
  try {
    writeSync(handle, text);
    fsyncSync(handle);
  } finally {
    closeSync(handle);
  }
}

export function replace_file_atomically(target_path, text) {
  const temporary_path = `${target_path}${TEMPORARY_FILE_SUFFIX}`;
  try {
    write_and_sync(temporary_path, text);
    renameSync(temporary_path, target_path);
  } catch (error) {
    rmSync(temporary_path, { force: true });
    throw error;
  }
}
