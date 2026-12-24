import { buildSchema, introspectionFromSchema } from 'graphql';
import { describe, expect, it } from 'vitest';
import { ANILIST_ENTITY_ID_FIELD, ANILIST_PAGE_FIELD, RESPONSE_CLASS_DATA, type anilist_request_pipeline } from '../../../kernel';
import { run_api_drift_check, type drift_check_options, type drift_report } from './drift_check';
import type { drift_finding } from './drift_comparison';
import { CHANGELOG_THREAD_COMMENTS_FIELD, DRIFT_CHANGELOG_REQUEST_KIND, DRIFT_INTROSPECTION_REQUEST_KIND, DRIFT_MESSAGE, DRIFT_SEVERITY_FAIL, DRIFT_SEVERITY_INFO, DRIFT_SEVERITY_WARN } from './drift_constants';
import { EARLIER_COMMIT_HASH, NEWER_COMMIT_HASH } from './drift_test_support';
import { collect_used_surface } from './used_surface';

const BASE_SCHEMA_TEXT = `
  enum Status { FINISHED RELEASING }
  type Media { id: Int status: Status score: Int }
  type Query { Media(id: Int): Media }
`;
const CURRENT_QUERY = { query_name: 'sample#current_names', query_text: 'query Sample { Media { id status } }' };
const SEEN = { format_version: 1, changelog_comment_id: 10, docs_commit_hash: EARLIER_COMMIT_HASH } as const;
const committed_surface = collect_used_surface(buildSchema(BASE_SCHEMA_TEXT), [CURRENT_QUERY.query_text]);

/** Recorded answers by request kind; a request without one fails like an unexpected response. */
function answering_pipeline(answers: Readonly<Record<string, unknown>>): anilist_request_pipeline {
  return {
    send_request: ({ request_kind, variant_ladder }) =>
      Promise.resolve(
        request_kind in answers
          ? { outcome_kind: RESPONSE_CLASS_DATA, answered_data: answers[request_kind], error_messages: [], variant_label: variant_ladder[0].variant_label, degraded: false, attempt_count: 1 }
          : { outcome_kind: 'unexpected', error_messages: [], attempt_count: 1 },
      ),
  };
}

const live_answers = (schema_text: string, comment_id: number) => ({
  [DRIFT_INTROSPECTION_REQUEST_KIND]: introspectionFromSchema(buildSchema(schema_text)),
  [DRIFT_CHANGELOG_REQUEST_KIND]: { [ANILIST_PAGE_FIELD]: { [CHANGELOG_THREAD_COMMENTS_FIELD]: [{ [ANILIST_ENTITY_ID_FIELD]: comment_id }] } },
});

function sources_answering(answers: Readonly<Record<string, unknown>>, docs_commit_hash: string | undefined) {
  return { pipeline: answering_pipeline(answers), read_docs_commit_hash: () => Promise.resolve(docs_commit_hash) };
}

function expect_findings(report: drift_report, field_name: keyof drift_finding, ...expected_values: readonly string[]) {
  expect(report.findings.map((finding) => finding[field_name])).toEqual(expected_values);
}

function check(overrides: Partial<drift_check_options>) {
  return run_api_drift_check({
    ...sources_answering(live_answers(BASE_SCHEMA_TEXT, SEEN.changelog_comment_id), SEEN.docs_commit_hash),
    current_queries: [CURRENT_QUERY],
    fallback_queries: [],
    committed_surface,
    seen: SEEN,
    ...overrides,
  });
}

async function check_without_findings(overrides: Partial<drift_check_options>) {
  const report = await check(overrides);
  expect(report.findings).toEqual([]);
  return report;
}

describe('API drift check', () => {
  it('finds nothing when nothing changed', async () => {
    const report = await check_without_findings({});
    expect(report.requires_full_build).toBe(false);
  });

  it('asks for a full build for a changed schema and reports news', async () => {
    const changed_schema_text = BASE_SCHEMA_TEXT.replace('RELEASING', 'RELEASING HIATUS');
    const report = await check(sources_answering(live_answers(changed_schema_text, SEEN.changelog_comment_id + 1), NEWER_COMMIT_HASH));
    expect_findings(report, 'severity', DRIFT_SEVERITY_WARN, DRIFT_SEVERITY_INFO, DRIFT_SEVERITY_INFO);
    expect(report.requires_full_build).toBe(true);
    expect(report.changelog_comment_id).toBe(SEEN.changelog_comment_id + 1);
    expect(report.docs_commit_hash).toBe(NEWER_COMMIT_HASH);
  });

  it('fails for an invalid current query and only warns for an invalid fallback', async () => {
    const invalid_query = { query_name: 'sample#previous_names', query_text: 'query Sample { Media { removed } }' };
    const failed = await check({ current_queries: [CURRENT_QUERY, invalid_query] });
    expect_findings(failed, 'severity', DRIFT_SEVERITY_FAIL);
    const warned = await check({ fallback_queries: [invalid_query] });
    expect_findings(warned, 'severity', DRIFT_SEVERITY_WARN);
    expect(warned.requires_full_build).toBe(false);
  });

  it('does not treat a field the queries dropped as drift', async () => {
    await check_without_findings({ current_queries: [{ query_name: 'sample', query_text: 'query Sample { Media { id } }' }] });
  });

  it('warns about every source it cannot read and keeps building', async () => {
    const report = await check(sources_answering({}, undefined));
    expect_findings(report, 'message', DRIFT_MESSAGE.introspection_unavailable, DRIFT_MESSAGE.unreadable_changelog, DRIFT_MESSAGE.unreadable_docs);
    expect(report.requires_full_build).toBe(false);
    expect(report.live_surface).toBeUndefined();
  });

  it('asks the owner for a first baseline', async () => {
    const report = await check({ committed_surface: undefined });
    expect_findings(report, 'message', DRIFT_MESSAGE.missing_surface);
    expect(report.live_surface).toEqual(committed_surface);
  });
});
