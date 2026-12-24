import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const REPOSITORY_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PACKAGE_MANIFEST_NAME = 'package.json';

function read_manifest(directory) {
  const manifest_path = path.join(directory, PACKAGE_MANIFEST_NAME);
  return existsSync(manifest_path) ? JSON.parse(readFileSync(manifest_path, 'utf8')) : undefined;
}

export function find_binary_path(package_name, binary_name) {
  let directory = path.dirname(fileURLToPath(import.meta.resolve(package_name)));
  while (read_manifest(directory)?.name !== package_name) {
    directory = path.dirname(directory);
  }
  const { bin } = read_manifest(directory);
  return path.join(directory, typeof bin === 'string' ? bin : bin[binary_name]);
}

export function is_main_module(module_url) {
  return module_url === pathToFileURL(process.argv[1]).href;
}

const SKIPPED_DIRECTORY_NAMES = new Set(['node_modules', 'dist']);

export function collect_files(root_directory, is_wanted_file_name) {
  const files = [];
  for (const entry of readdirSync(root_directory, { withFileTypes: true })) {
    const entry_path = path.join(root_directory, entry.name);
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRECTORY_NAMES.has(entry.name)) {
        files.push(...collect_files(entry_path, is_wanted_file_name));
      }
    } else if (is_wanted_file_name(entry.name)) {
      files.push(entry_path);
    }
  }
  return files;
}
