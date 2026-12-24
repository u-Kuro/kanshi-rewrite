// The calls of github_releases.mjs on a folder, so that the workflow runs under nektos/act with no GitHub or token.
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { UPLOADED_ASSET_STATE } from './initial_data_publisher.mjs';
import { replace_file_atomically } from './replace_file_atomically.mjs';

const RELEASE_LIST_FILE_NAME = 'releases.json';

export function create_local_releases(folder_path) {
  const list_path = path.join(folder_path, RELEASE_LIST_FILE_NAME);
  const read_list = () => (existsSync(list_path) ? JSON.parse(readFileSync(list_path, 'utf8')) : []);
  const write_list = (releases) => replace_file_atomically(list_path, JSON.stringify(releases));
  const change_release = (release_id, change) => write_list(read_list().map((release) => (release.id === release_id ? change(release) : release)));
  const asset_folder = (release) => path.join(folder_path, String(release.id));
  return {
    list_releases: async () => read_list(),
    create_draft: async (tag_name) => {
      const releases = read_list();
      const draft = { id: 1 + Math.max(0, ...releases.map(({ id }) => id)), tag_name, draft: true, assets: [] };
      await mkdir(asset_folder(draft), { recursive: true });
      write_list([...releases, draft]);
      return draft;
    },
    upload_asset: async (release, asset_name, bytes) => {
      const asset_path = path.join(asset_folder(release), asset_name);
      await writeFile(asset_path, bytes);
      const asset = { name: asset_name, state: UPLOADED_ASSET_STATE, size: bytes.length, path: asset_path };
      change_release(release.id, (stored) => ({ ...stored, assets: [...stored.assets, asset] }));
      return asset;
    },
    publish_release: async (release) => change_release(release.id, (stored) => ({ ...stored, draft: false })),
    delete_release: async (release) => {
      write_list(read_list().filter(({ id }) => id !== release.id));
      await rm(asset_folder(release), { recursive: true, force: true });
    },
    // A folder has no git tags.
    delete_tag: async () => {},
    download_asset: async (asset) => readFile(asset.path),
  };
}
