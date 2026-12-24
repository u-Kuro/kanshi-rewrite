import { describe, expect, it, vi } from 'vitest';
import type { file_fetch, key_value_storage } from '../../../kernel';
import { create_memory_key_value_storage } from '../../../kernel/storage/storage_test_support';
import { load_fixture } from '../../../kernel/contracts/contract_fixtures_test_support';
import { LAST_GOOD_MANIFEST_STORAGE_KEY, VERSION_MANIFEST_TIMEOUT_MILLISECONDS } from './version_manifest_constants';
import { read_version_manifest } from './version_manifest_reader';

const valid_manifest = load_fixture('version_manifest.json');
const manifest_addresses = ['https://first.example/link', 'https://second.example/link', 'https://third.example/link'];

type address_answer = () => Response;

function respond_with(body_text: string, response_init?: ResponseInit): address_answer {
  return () => new Response(body_text, response_init);
}

const valid_manifest_text = JSON.stringify(valid_manifest);
const answer_valid = respond_with(valid_manifest_text);
const answer_nothing: address_answer = () => {
  throw new TypeError('unreachable address');
};
const answer_missing = respond_with(valid_manifest_text, { status: 404 });
const answer_not_json = respond_with('<html></html>');
const answer_wrong_shape = respond_with('{"release_number":1}');

function read_with_answers(answers: readonly address_answer[], manifest_storage: key_value_storage) {
  const asked_addresses: string[] = [];
  const fetch_file: file_fetch = (file_url) => {
    const answer = answers[asked_addresses.push(file_url) - 1] ?? answer_nothing;
    return Promise.resolve().then(answer);
  };
  return { asked_addresses, manifest: read_version_manifest({ manifest_urls: manifest_addresses, fetch_file, manifest_storage }) };
}

async function expect_no_manifest(manifest_storage: key_value_storage): Promise<void> {
  expect(await read_with_answers([], manifest_storage).manifest).toBeUndefined();
}

describe('read_version_manifest', () => {
  it('asks the addresses in order until one gives a valid link file', async () => {
    const attempt = read_with_answers([answer_nothing, answer_not_json, answer_valid], create_memory_key_value_storage());
    expect(await attempt.manifest).toEqual(valid_manifest);
    expect(attempt.asked_addresses).toEqual(manifest_addresses);
  });

  it('asks no further address after a valid one', async () => {
    const attempt = read_with_answers([answer_valid], create_memory_key_value_storage());
    await attempt.manifest;
    expect(attempt.asked_addresses).toHaveLength(1);
  });

  it('falls back to the last good copy when every address fails or is invalid', async () => {
    const manifest_storage = create_memory_key_value_storage();
    await read_with_answers([answer_valid], manifest_storage).manifest;
    const offline_attempt = read_with_answers([answer_missing, answer_wrong_shape, answer_nothing], manifest_storage);
    expect(await offline_attempt.manifest).toEqual(valid_manifest);
  });

  it('gives nothing without an answer and without a copy it can read', async () => {
    const manifest_storage = create_memory_key_value_storage();
    await expect_no_manifest(manifest_storage);
    manifest_storage.write_text(LAST_GOOD_MANIFEST_STORAGE_KEY, JSON.stringify({ format_version: 0, manifest: valid_manifest }));
    await expect_no_manifest(manifest_storage);
  });

  it('gives each request a time limit', async () => {
    const time_limit = vi.spyOn(AbortSignal, 'timeout');
    await read_with_answers([answer_valid], create_memory_key_value_storage()).manifest;
    expect(time_limit).toHaveBeenCalledWith(VERSION_MANIFEST_TIMEOUT_MILLISECONDS);
    time_limit.mockRestore();
  });
});
