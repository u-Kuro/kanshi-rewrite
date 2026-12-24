// Browser smoke run: serves the built web app at its published address from disk, answers AniList from fixtures and drives the screens once.
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';
import * as smoke from './smoke_constants.mjs';

async function build_catalog_file() {
  const fixture_entry = JSON.parse(await readFile(smoke.MEDIA_ENTRY_FIXTURE, 'utf8'));
  const media_ids = Array.from({ length: smoke.FIXTURE_ENTRY_COUNT }, (_, entry_index) => entry_index + 1);
  const entry_lines = media_ids.map((media_id) => ({
    record_kind: smoke.INITIAL_DATA_RECORD_KINDS.media_entry,
    record: { ...fixture_entry, media_id, popularity: media_id, title: { romaji: `Smoke title ${media_id}`, english: null, native: null } },
  }));
  const trailer = { trailer_id: smoke.TRAILER_VIDEO_ID, site: 'youtube', thumbnail: null };
  const details_lines = media_ids.map((media_id) => ({
    record_kind: smoke.INITIAL_DATA_RECORD_KINDS.media_entry_details,
    record: { media_id, description: null, banner_image: null, trailer, duration: null },
  }));
  const manifest = {
    kind: 'initial_data',
    format_version: 1,
    release_label: '2026.12.18.11.22',
    written_by_release_number: 1,
    record_counts: {
      [smoke.INITIAL_DATA_RECORD_KINDS.media_entry]: entry_lines.length,
      [smoke.INITIAL_DATA_RECORD_KINDS.media_entry_details]: details_lines.length,
    },
  };
  return gzipSync([manifest, ...entry_lines, ...details_lines].map((line) => `${JSON.stringify(line)}\n`).join(''));
}

async function answer_app_file(route, file_name, catalog_file) {
  if (file_name === smoke.CATALOG_FILE_NAME) {
    return route.fulfill({ body: catalog_file });
  }
  try {
    const body = await readFile(new URL(file_name, smoke.BUILT_APP_FOLDER));
    return route.fulfill({ body, contentType: smoke.CONTENT_TYPES[extname(file_name)] });
  } catch {
    return route.fulfill({ status: smoke.NOT_FOUND_STATUS });
  }
}

const is_youtube_host = (host_name) => smoke.YOUTUBE_HOSTS.some((youtube_host) => host_name === youtube_host || host_name.endsWith(`.${youtube_host}`));
const uses_real_youtube = process.env[smoke.REAL_YOUTUBE_VARIABLE] === smoke.REAL_YOUTUBE_ENABLED;

/** App files come from disk and AniList is answered here. Only YouTube, when asked for, is reached for real. */
function answer_request(route, catalog_file, seen_queries) {
  const address = new URL(route.request().url());
  if (address.href.startsWith(smoke.APP_ADDRESS)) {
    return answer_app_file(route, address.pathname.slice(1) || smoke.INDEX_FILE_NAME, catalog_file);
  }
  if (address.host === smoke.ANILIST_API_HOST) {
    const { query, variables } = route.request().postDataJSON() ?? {};
    const [, operation_name] = smoke.OPERATION_NAME_PATTERN.exec(query ?? '') ?? [];
    seen_queries.push(operation_name);
    const answer = smoke.ANILIST_ANSWERS[operation_name] ?? smoke.answer_empty_page;
    return route.fulfill({ json: { [smoke.ANSWER_KEY]: answer(variables) }, headers: { 'access-control-allow-origin': '*' } });
  }
  if (address.host === smoke.ANILIST_SITE_HOST) {
    // A page that moves on by itself, because a redirected request would not come back through this handler.
    return route.fulfill({ contentType: smoke.CONTENT_TYPES['.html'], body: `<script>location.replace(${JSON.stringify(smoke.SIGNED_IN_ADDRESS)})</script>` });
  }
  if (uses_real_youtube && is_youtube_host(address.hostname)) {
    return route.continue();
  }
  return route.abort();
}

async function run_step(step_name, work, failures) {
  const started_at = performance.now();
  const describe_duration = () => `${((performance.now() - started_at) / smoke.MILLISECONDS_PER_SECOND).toFixed(1)} s`;
  try {
    await work();
    console.log(`PASS ${step_name} (${describe_duration()})`);
  } catch (error) {
    failures.push(step_name);
    console.log(`FAIL ${step_name} (${describe_duration()}): ${error.message.split('\n')[0]}`);
  }
}

const catalog_file = await build_catalog_file();
const browser = await chromium.launch({ executablePath: process.env.SMOKE_BROWSER_PATH, headless: !uses_real_youtube });
const context = await browser.newContext();
const seen_queries = [];
const failures = [];
await context.route('**/*', (route) => answer_request(route, catalog_file, seen_queries));
const page = await context.newPage();
page.setDefaultTimeout(smoke.STEP_TIMEOUT_MILLISECONDS);
page.on('pageerror', (error) => failures.push(`page error: ${error.message}`));
page.on('requestfailed', (request) => console.log(`refused: ${request.url()}`));
page.on('response', (response) => response.status() >= smoke.FIRST_FAILURE_STATUS && console.log(`status ${response.status()}: ${response.url()}`));

await run_step('first start stores the catalog and shows cards', async () => {
  await page.goto(smoke.APP_ADDRESS);
  await page.locator(smoke.CARD_SELECTOR).first().waitFor();
}, failures);
await run_step('a long press opens the options', async () => {
  await page.locator(smoke.CARD_SELECTOR).first().click({ delay: smoke.LONG_PRESS_MILLISECONDS });
  await page.locator(smoke.OPEN_DIALOG_SELECTOR).waitFor();
  console.log(`dialog: ${(await page.locator(smoke.OPEN_DIALOG_SELECTOR).innerText()).replaceAll('\n', ' | ').slice(0, 300)}`);
  await page.locator(smoke.OPEN_DIALOG_SELECTOR).getByText(smoke.CLOSE_TEXT).click();
}, failures);
async function count_stored_records() {
  return page.evaluate(async () => {
    const settle = (request) => new Promise((resolve) => (request.onsuccess = () => resolve(request.result)));
    const [{ name }] = await indexedDB.databases();
    const database = await settle(indexedDB.open(name));
    const counts = {};
    for (const store_name of database.objectStoreNames) {
      const store = database.transaction(store_name).objectStore(store_name);
      counts[store_name] = await settle(store.count());
      if (store_name.includes('recommend') && counts[store_name] > 0) {
        counts[`${store_name}_sample`] = JSON.stringify((await settle(store.getAll(null, 1)))[0]).slice(0, 400);
      }
    }
    database.close();
    return counts;
  });
}

await run_step('signing in returns to the app with the name shown', async () => {
  await page.getByText(smoke.SIGN_IN_TEXT).click();
  await page.getByText(smoke.VIEWER_NAME).waitFor();
}, failures);
await run_step('an update run finishes with the real worker', async () => {
  await page.getByText(smoke.UPDATE_NOW_TEXT).click();
  await page.waitForTimeout(smoke.LONG_PRESS_MILLISECONDS);
  await page.getByText(smoke.UPDATE_NOW_TEXT).waitFor();
  if ((await page.locator(smoke.STATUS_SELECTOR).allInnerTexts()).includes(smoke.UPDATE_FAILED_TEXT)) {
    throw new Error(smoke.UPDATE_FAILED_TEXT);
  }
}, failures);

const TRAILER_STEP_NAME = 'a YouTube trailer plays in the details popup';
if (uses_real_youtube) {
  await run_step(TRAILER_STEP_NAME, async () => {
    await page.locator(smoke.CARD_SELECTOR).first().click();
    const player_frame = page.locator(smoke.TRAILER_FRAME_SELECTOR).first();
    await player_frame.contentFrame().locator(smoke.YOUTUBE_PLAYER_SELECTOR).waitFor();
    await page.waitForTimeout(smoke.TRAILER_SETTLE_MILLISECONDS);
    if ((await player_frame.count()) === 0) {
      throw new Error('YouTube refused to embed the trailer');
    }
  }, failures);
} else {
  console.log(`SKIP ${TRAILER_STEP_NAME}: set ${smoke.REAL_YOUTUBE_VARIABLE}=${smoke.REAL_YOUTUBE_ENABLED}`);
}

console.log(JSON.stringify(await count_stored_records(), null, 1));
console.log(`status lines: ${(await page.locator(smoke.STATUS_SELECTOR).allInnerTexts()).join(' | ')}`);
console.log(`AniList queries: ${seen_queries.join(', ')}`);
await browser.close();
process.exitCode = failures.length;
console.log(failures.length === 0 ? 'SMOKE PASS' : `SMOKE FAIL: ${failures.join('; ')}`);
