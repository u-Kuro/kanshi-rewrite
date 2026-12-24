// Publishes the initial_data file as a GitHub release so that readers of /latest see the old or the new one (ACID).
import { createReadStream } from 'node:fs';
import { readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';

/** Only releases with such a tag are ever touched; app releases stay as they are. */
const DATA_TAG_PATTERN = /^data-\d{4}\.\d{2}\.\d{2}\.\d{2}\.\d{2}$/;
const DATA_TAG_PREFIX = 'data-';
const RETAINED_RELEASE_COUNT = 3;
export const UPLOADED_ASSET_STATE = 'uploaded';
const PARTIAL_FILE_SUFFIX = '.partial';

async function read_release_label(file_path) {
  const lines = createInterface({ input: createReadStream(file_path).pipe(createGunzip()), crlfDelay: Infinity });
  for await (const first_line of lines) {
    lines.close();
    return JSON.parse(first_line).release_label;
  }
  throw new Error(`${file_path} is empty`);
}

/** Newest first: the label in the tag sorts by date. */
async function list_data_releases(github) {
  const releases = await github.list_releases();
  return releases
    .filter((release) => DATA_TAG_PATTERN.test(release.tag_name))
    .sort((first, second) => second.tag_name.localeCompare(first.tag_name));
}

/** Old published releases and the drafts that failed runs left. */
function select_stale_releases(data_releases) {
  const published = data_releases.filter((release) => !release.draft);
  return [...published.slice(RETAINED_RELEASE_COUNT), ...data_releases.filter((release) => release.draft)];
}

async function delete_data_release(github, release) {
  await github.delete_release(release);
  // A draft has no tag yet.
  if (!release.draft) {
    await github.delete_tag(release.tag_name);
  }
}

export async function publish_initial_data({ github, file_path, dry_run, log }) {
  const tag_name = DATA_TAG_PREFIX + (await read_release_label(file_path));
  if (!DATA_TAG_PATTERN.test(tag_name)) {
    throw new Error(`${file_path} has no usable release label`);
  }
  const bytes = await readFile(file_path);
  if (dry_run) {
    log(`dry run: would publish ${tag_name} (${bytes.length} bytes)`);
    for (const release of select_stale_releases(await list_data_releases(github))) {
      log(`dry run: stale now: ${release.tag_name}`);
    }
    return;
  }
  const draft = await github.create_draft(tag_name);
  const asset = await github.upload_asset(draft, path.basename(file_path), bytes);
  if (asset.state !== UPLOADED_ASSET_STATE || asset.size !== bytes.length) {
    throw new Error(`the upload of ${tag_name} is incomplete`);
  }
  await github.publish_release(draft);
  log(`published ${tag_name}`);
  // Only after the new one is live, so that a failure leaves extra files and never missing ones.
  for (const release of select_stale_releases(await list_data_releases(github))) {
    await delete_data_release(github, release);
    log(`deleted ${release.tag_name}`);
  }
}

/** Writes the newest published file to output_path; writes nothing and answers false when there is none. */
export async function fetch_published_data({ github, output_path }) {
  const asset_name = path.basename(output_path);
  for (const release of await list_data_releases(github)) {
    const asset = release.draft ? undefined : release.assets.find((candidate) => candidate.name === asset_name);
    if (asset !== undefined) {
      const partial_path = output_path + PARTIAL_FILE_SUFFIX;
      await writeFile(partial_path, await github.download_asset(asset));
      await rename(partial_path, output_path);
      return true;
    }
  }
  return false;
}
