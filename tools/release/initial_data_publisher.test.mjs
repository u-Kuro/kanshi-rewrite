import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { create_github_releases } from './github_releases.mjs';
import { fetch_published_data, publish_initial_data } from './initial_data_publisher.mjs';

const ASSET_NAME = 'initial_data.gzip';
const APP_TAG = '2026.12.01.00.00';
const OLD_TAGS = ['data-2026.12.02.00.00', 'data-2026.12.09.00.00', 'data-2026.12.16.00.00'];
const NEW_TAG = 'data-2026.12.23.06.00';
const NEW_BYTES = gzipSync(JSON.stringify({ release_label: NEW_TAG.slice('data-'.length) }));

let server;
let api_url;
let directory;
let releases;
let deleted_tags;
let methods;
let fail_upload;
let reader_views;

const complete_release = (tag_name, release_id) => ({
  id: release_id,
  tag_name,
  draft: false,
  assets: [{ name: ASSET_NAME, state: 'uploaded', size: tag_name.length, url: `${api_url}/assets/${release_id}`, bytes: tag_name }],
});

/** What a reader of /latest gets: the newest published data release. */
function latest_view() {
  const latest = releases
    .filter((release) => !release.draft && release.tag_name.startsWith('data-'))
    .sort((first, second) => second.tag_name.localeCompare(first.tag_name))[0];
  return latest && { tag_name: latest.tag_name, complete: latest.assets.some((asset) => asset.state === 'uploaded') };
}

async function handle(request, response) {
  const url = new URL(request.url, api_url);
  const chunks = await request.toArray();
  const body = Buffer.concat(chunks);
  methods.push(request.method);
  const answer = (status, value) => {
    reader_views.push(latest_view());
    response.writeHead(status).end(value === undefined ? undefined : Buffer.isBuffer(value) ? value : JSON.stringify(value));
  };
  const release = releases.find((candidate) => url.pathname.split('/').includes(String(candidate.id)));
  if (url.pathname.startsWith('/assets/')) {
    return answer(200, Buffer.from(releases.find((candidate) => url.pathname.endsWith(`/${candidate.id}`)).assets[0].bytes));
  }
  if (url.pathname.startsWith('/upload/')) {
    if (fail_upload) {
      return answer(500);
    }
    const asset = { name: url.searchParams.get('name'), state: 'uploaded', size: body.length };
    release.assets.push(asset);
    return answer(201, asset);
  }
  if (url.pathname.includes('/git/refs/tags/')) {
    deleted_tags.push(url.pathname.split('/').at(-1));
    return answer(204);
  }
  if (request.method === 'GET') {
    return answer(200, releases);
  }
  if (request.method === 'POST') {
    const release_id = 100 + releases.length;
    const draft = { ...JSON.parse(body), id: release_id, assets: [], upload_url: `${api_url}/upload/${release_id}{?name,label}` };
    releases.push(draft);
    return answer(201, draft);
  }
  if (request.method === 'PATCH') {
    Object.assign(release, JSON.parse(body));
    return answer(200, release);
  }
  releases.splice(releases.indexOf(release), 1);
  return answer(204);
}

const github = () => create_github_releases({ api_url, repository: 'owner/name', token: 'test' });
const publish = (options = {}) =>
  publish_initial_data({ github: github(), file_path: path.join(directory, ASSET_NAME), dry_run: false, log: () => {}, ...options });
const tag_names = () => releases.map((release) => release.tag_name).sort();

describe('initial data publisher', () => {
  before(async () => {
    server = createServer(handle);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    api_url = `http://127.0.0.1:${server.address().port}`;
    directory = await mkdtemp(path.join(tmpdir(), 'publisher-'));
  });
  after(async () => {
    server.close();
    await rm(directory, { recursive: true, force: true });
  });
  beforeEach(async () => {
    releases = [APP_TAG, ...OLD_TAGS].map((tag_name, index) => complete_release(tag_name, index + 1));
    deleted_tags = [];
    methods = [];
    reader_views = [];
    fail_upload = false;
    await writeFile(path.join(directory, ASSET_NAME), NEW_BYTES);
  });

  test('readers never see a partial release, and only old data releases are pruned', async () => {
    await publish();
    assert.ok(reader_views.every((view) => view.complete));
    assert.equal(reader_views.at(-1).tag_name, NEW_TAG);
    assert.deepEqual(tag_names(), [APP_TAG, OLD_TAGS[1], OLD_TAGS[2], NEW_TAG].sort());
    assert.deepEqual(deleted_tags, [OLD_TAGS[0]]);
  });

  test('a failed upload keeps the old release live; the next run removes the left draft', async () => {
    fail_upload = true;
    await assert.rejects(publish());
    assert.ok(reader_views.every((view) => view.complete && view.tag_name === OLD_TAGS[2]));
    fail_upload = false;
    await publish();
    assert.equal(releases.filter((release) => release.draft).length, 0);
    assert.ok(reader_views.every((view) => view.complete));
  });

  test('a dry run only reads', async () => {
    await publish({ dry_run: true });
    assert.deepEqual(methods, ['GET']);
  });

  test('fetches the newest published file, or nothing', async () => {
    const output_path = path.join(directory, ASSET_NAME);
    assert.equal(await fetch_published_data({ github: github(), output_path }), true);
    assert.equal(await readFile(output_path, 'utf8'), OLD_TAGS[2]);
    releases = [];
    assert.equal(await fetch_published_data({ github: github(), output_path }), false);
  });
});
