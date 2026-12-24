import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

/**
 * @param {string} name_prefix
 * @returns {Promise<string>}
 */
export function make_temporary_directory(name_prefix) {
  return mkdtemp(path.join(tmpdir(), name_prefix));
}

/**
 * @param {string} directory
 * @returns {Promise<void>}
 */
export function remove_temporary_directory(directory) {
  return rm(directory, { recursive: true, force: true });
}
