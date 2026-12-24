import { describe, expect, it } from 'vitest';
import * as valibot from 'valibot';
import { container_header_schema, container_manifest_line_schema } from './container_manifest';
import { version_manifest_schema } from './version_manifest';
import { load_fixture } from './contract_fixtures_test_support';

function parse_fixture<schema_type extends valibot.GenericSchema>(
  schema_to_use: schema_type,
  fixture_file_name: string,
): valibot.InferOutput<schema_type> {
  return valibot.parse(schema_to_use, load_fixture(fixture_file_name));
}

function is_accepted(schema_to_use: valibot.GenericSchema, candidate: unknown): boolean {
  return valibot.safeParse(schema_to_use, candidate).success;
}

const NEWER_FORMAT_WRITER_NUMBER = 202703010900;
const INITIAL_DATA_MEDIA_ENTRY_COUNT = 97622;
const BACKUP_FIXTURE_NAME = 'container_manifest_backup.json';
const VERSION_FIXTURE_NAME = 'version_manifest.json';

describe('container manifest line', () => {
  it('parses the initial_data fixture that carries query_revision', () => {
    const initial_data_line = parse_fixture(container_manifest_line_schema, 'container_manifest_initial_data.json');
    expect(initial_data_line.query_revision).toBe(1);
    expect(initial_data_line.record_counts['media_entry']).toBe(INITIAL_DATA_MEDIA_ENTRY_COUNT);
  });

  it('parses the backup fixture that has no query_revision', () => {
    expect(parse_fixture(container_manifest_line_schema, BACKUP_FIXTURE_NAME).query_revision).toBeUndefined();
  });

  it('rejects a newer format_version while the loose header still names the writer', () => {
    const newer_format_fixture = load_fixture('container_manifest_newer_format.json');
    expect(is_accepted(container_manifest_line_schema, newer_format_fixture)).toBe(false);
    expect(valibot.parse(container_header_schema, newer_format_fixture).written_by_release_number).toBe(NEWER_FORMAT_WRITER_NUMBER);
  });

  const rejected_line_overrides: readonly Record<string, unknown>[] = [{ surprise: 1 }, { record_counts: { category: -1 } }];

  it.each(rejected_line_overrides)('rejects the backup line with the override %j', (line_overrides) => {
    const backup_line = load_fixture(BACKUP_FIXTURE_NAME) as Record<string, unknown>;
    expect(is_accepted(container_manifest_line_schema, { ...backup_line, ...line_overrides })).toBe(false);
  });
});

describe('version manifest', () => {
  const version_fixture = load_fixture(VERSION_FIXTURE_NAME) as Record<string, unknown>;
  const release_number = version_fixture['release_number'] as number;
  const android_fixture = version_fixture['android'] as Record<string, unknown>;

  const rejected_version_overrides: readonly Record<string, unknown>[] = [
    { minimum_release_number: release_number + 1 },
    { web_initial_data_urls: [] },
    { android_initial_data_urls: [] },
    { android: { ...android_fixture, apk_sha256: 'xyz' } },
  ];

  it.each(rejected_version_overrides)('rejects the version manifest with the override %j', (version_overrides) => {
    expect(is_accepted(version_manifest_schema, { ...version_fixture, ...version_overrides })).toBe(false);
  });

  it('parses the version manifest fixture', () => {
    expect(is_accepted(version_manifest_schema, version_fixture)).toBe(true);
  });
});
