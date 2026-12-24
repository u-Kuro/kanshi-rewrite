// @vitest-environment node
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { make_temporary_directory, remove_temporary_directory } from '../../../../../tools/test/temporary_directory_test_support.mjs';
import { HTTP_STATUS_FORBIDDEN } from '../../../kernel';
import { answer_offline, answer_with } from '../../../kernel/connectivity/answering_fetch_test_support';
import type { drift_report } from '../core/drift_check';
import type { named_query_text } from '../core/drift_comparison';
import { EARLIER_COMMIT_HASH, NEWER_COMMIT_HASH } from '../core/drift_test_support';
import { COMMITTED_CONTRACTS_DIRECTORY } from './contracts_directory_test_support';
import { fetch_docs_commit_hash } from './docs_commit_hash_fetch';
import { read_drift_inputs, write_drift_baseline } from './drift_baseline_files';

const SAMPLE_TYPE_NAME = 'Media';
const LIVE_SURFACE = { used_fields: {}, type_fields: { [SAMPLE_TYPE_NAME]: ['id'] }, enum_values: {} };
const QUERY_DOCUMENT = `# query_revision: 1
# variant: current_names
query Sample { Media { id } }
# variant: previous_names
query Sample { Media { oldId } }
`;

let directory = '';

beforeEach(async () => {
  directory = await make_temporary_directory('drift-');
  writeFileSync(path.join(directory, 'sample.graphql'), QUERY_DOCUMENT);
  writeFileSync(path.join(directory, 'drift_seen.json'), JSON.stringify({ format_version: 1, changelog_comment_id: 5, docs_commit_hash: EARLIER_COMMIT_HASH }));
});

afterEach(() => remove_temporary_directory(directory));

const report = { findings: [], requires_full_build: false, live_surface: LIVE_SURFACE, changelog_comment_id: undefined, docs_commit_hash: NEWER_COMMIT_HASH };
const query_names_of = (queries: readonly named_query_text[]) => queries.map(({ query_name }) => query_name);

function write_and_read_back(written_report: drift_report) {
  write_drift_baseline(directory, read_drift_inputs(directory).seen, written_report);
  return read_drift_inputs(directory);
}

describe('drift baseline files', () => {
  it('reads the committed contracts', () => {
    expect(read_drift_inputs(COMMITTED_CONTRACTS_DIRECTORY).current_queries).not.toEqual([]);
  });

  it('splits the current texts from the fallbacks', () => {
    const inputs = read_drift_inputs(directory);
    expect(query_names_of(inputs.current_queries)).toEqual(['sample.graphql#current_names']);
    expect(query_names_of(inputs.fallback_queries)).toEqual(['sample.graphql#previous_names']);
    expect(inputs.committed_surface).toBeUndefined();
  });

  it('writes what was read live and keeps the rest', () => {
    const inputs = write_and_read_back(report);
    expect(inputs.committed_surface).toEqual({ format_version: 1, ...LIVE_SURFACE });
    expect(inputs.seen).toEqual({ format_version: 1, changelog_comment_id: 5, docs_commit_hash: NEWER_COMMIT_HASH });
  });

  it('writes no surface when the schema could not be read', () => {
    expect(write_and_read_back({ ...report, live_surface: undefined }).committed_surface).toBeUndefined();
    expect(readFileSync(path.join(directory, 'drift_seen.json'), 'utf8')).toContain(NEWER_COMMIT_HASH);
  });
});

describe('documentation commit hash', () => {
  it('reads the bare hash and nothing else', async () => {
    await expect(fetch_docs_commit_hash(answer_with(`${NEWER_COMMIT_HASH}\n`), 'token')).resolves.toBe(NEWER_COMMIT_HASH);
    const unusable_answers = [answer_with(NEWER_COMMIT_HASH, HTTP_STATUS_FORBIDDEN), answer_with('<html>'), answer_offline];
    for (const unusable_answer of unusable_answers) {
      await expect(fetch_docs_commit_hash(unusable_answer, undefined)).resolves.toBeUndefined();
    }
  });
});
