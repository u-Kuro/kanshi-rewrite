import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { fetch_published_data, publish_initial_data } from './initial_data_publisher.mjs';
import { create_local_releases } from './local_releases.mjs';

const ASSET_NAME = 'initial_data.gzip';
const RELEASE_LABELS = ['2026.12.02.00.00', '2026.12.09.00.00', '2026.12.16.00.00', '2026.12.23.00.00'];

let directory;

before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), 'local_releases_'));
});

after(async () => {
  await rm(directory, { recursive: true, force: true });
});

test('publishes into a folder, keeps the three newest releases and reads the newest back', async () => {
  const github = create_local_releases(path.join(directory, 'releases'));
  const file_path = path.join(directory, ASSET_NAME);
  const output_folder = await mkdtemp(path.join(directory, 'fetched_'));
  const output_path = path.join(output_folder, ASSET_NAME);
  assert.equal(await fetch_published_data({ github, output_path }), false);
  for (const release_label of RELEASE_LABELS) {
    await writeFile(file_path, gzipSync(`${JSON.stringify({ release_label })}\n`));
    await publish_initial_data({ github, file_path, dry_run: false, log: () => {} });
  }
  const tag_names = (await github.list_releases()).map(({ tag_name }) => tag_name);
  assert.deepEqual(tag_names, RELEASE_LABELS.slice(1).map((release_label) => `data-${release_label}`));
  assert.equal(await fetch_published_data({ github, output_path }), true);
  assert.deepEqual(await readFile(output_path), await readFile(file_path));
});
