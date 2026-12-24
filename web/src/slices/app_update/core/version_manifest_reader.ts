import * as valibot from 'valibot';
import { find_first_result, read_versioned_record, version_manifest_schema, write_versioned_record } from '../../../kernel';
import type { file_fetch, key_value_storage, version_manifest } from '../../../kernel';
import { COMPILED_VERSION_MANIFEST_URLS, LAST_GOOD_MANIFEST_FORMAT_VERSION, LAST_GOOD_MANIFEST_STORAGE_KEY, VERSION_MANIFEST_TIMEOUT_MILLISECONDS } from './version_manifest_constants';

const last_good_manifest_record_schema = valibot.object({
  format_version: valibot.literal(LAST_GOOD_MANIFEST_FORMAT_VERSION),
  manifest: version_manifest_schema,
});

type last_good_manifest_record = valibot.InferOutput<typeof last_good_manifest_record_schema>;

export interface version_manifest_reader_options {
  /** Addresses of the link file, tried from first to last. */
  readonly manifest_urls: readonly string[];
  readonly fetch_file: file_fetch;
  readonly manifest_storage: key_value_storage;
}

/** Undefined when the address does not answer in time or answers anything but a valid link file. */
async function fetch_version_manifest(manifest_url: string, fetch_file: file_fetch): Promise<version_manifest | undefined> {
  try {
    const response = await fetch_file(manifest_url, { signal: AbortSignal.timeout(VERSION_MANIFEST_TIMEOUT_MILLISECONDS) });
    if (!response.ok) {
      return undefined;
    }
    const checked_manifest = valibot.safeParse(version_manifest_schema, await response.json());
    return checked_manifest.success ? checked_manifest.output : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The link file from the first address that gives a valid one, which becomes the last good copy on the device.
 * When no address does, the last good copy, or undefined when there has never been one.
 */
export async function read_version_manifest(options: version_manifest_reader_options): Promise<version_manifest | undefined> {
  const { manifest_urls, fetch_file, manifest_storage } = options;
  const fetched_manifest = await find_first_result(manifest_urls, (manifest_url) => fetch_version_manifest(manifest_url, fetch_file));
  if (fetched_manifest === undefined) {
    return read_versioned_record(manifest_storage, LAST_GOOD_MANIFEST_STORAGE_KEY, last_good_manifest_record_schema)?.manifest;
  }
  const record_to_store: last_good_manifest_record = { format_version: LAST_GOOD_MANIFEST_FORMAT_VERSION, manifest: fetched_manifest };
  write_versioned_record(manifest_storage, LAST_GOOD_MANIFEST_STORAGE_KEY, record_to_store);
  return fetched_manifest;
}

/** The one read the app makes: the addresses compiled into this release. */
export function read_compiled_version_manifest(
  reader_inputs: Pick<version_manifest_reader_options, 'fetch_file' | 'manifest_storage'>,
): Promise<version_manifest | undefined> {
  return read_version_manifest({ ...reader_inputs, manifest_urls: COMPILED_VERSION_MANIFEST_URLS });
}
