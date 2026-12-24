import { buildClientSchema, getIntrospectionQuery, type GraphQLSchema, type IntrospectionQuery } from 'graphql';
import * as valibot from 'valibot';
import changelog_comment_document from '../../../../../contracts/anilist/changelog_comment.graphql?raw';
import { ANILIST_ENTITY_ID_FIELD, ANILIST_PAGE_FIELD, QUERY_VARIANT_LABEL_CURRENT, read_query_document, type anilist_request_pipeline, anilist_page_answer_schema, } from '../../../kernel';
import { compare_used_surfaces, validate_query_texts, type drift_finding, type drift_severity, type named_query_text } from './drift_comparison';
import { ask_anilist, current_query_ladder } from './anilist_question';
import {
  CHANGELOG_THREAD_COMMENTS_FIELD,
  CHANGELOG_THREAD_ID,
  CHANGELOG_THREAD_VARIABLE_NAME,
  DRIFT_CHANGELOG_REQUEST_KIND,
  DRIFT_INTROSPECTION_REQUEST_KIND,
  DRIFT_MESSAGE,
  DRIFT_SEVERITY_FAIL,
  DRIFT_SEVERITY_INFO,
  DRIFT_SEVERITY_WARN,
} from './drift_constants';
import { changelog_comment_id_schema, type drift_seen_file } from './drift_records';
import { collect_used_surface, type used_surface } from './used_surface';

export interface drift_check_options {
  readonly pipeline: anilist_request_pipeline;
  /** Resolves undefined when the documentation repository cannot be read. */
  readonly read_docs_commit_hash: () => Promise<string | undefined>;
  /** The texts a build sends first: they must be valid, and their fields are the used surface. */
  readonly current_queries: readonly named_query_text[];
  /** The other variants: one that no longer validates is only a lost fallback. */
  readonly fallback_queries: readonly named_query_text[];
  readonly committed_surface: used_surface | undefined;
  readonly seen: drift_seen_file;
}

interface schema_check {
  readonly findings: readonly drift_finding[];
  /** The schema changed in a way that may change stored values: the next build reads everything again. */
  readonly requires_full_build: boolean;
  /** Undefined values could not be read live, so they cannot become the new baseline. */
  readonly live_surface: used_surface | undefined;
}

export interface drift_report extends schema_check {
  readonly changelog_comment_id: number | undefined;
  readonly docs_commit_hash: string | undefined;
}

const to_finding = (severity: drift_severity, message: string): drift_finding => ({ severity, message });

async function read_live_schema(pipeline: anilist_request_pipeline): Promise<GraphQLSchema | undefined> {
  const answered_data = await ask_anilist(pipeline, DRIFT_INTROSPECTION_REQUEST_KIND, current_query_ladder(getIntrospectionQuery()), {});
  try {
    // buildClientSchema checks the shape itself and throws for anything else.
    return buildClientSchema(answered_data as IntrospectionQuery);
  } catch {
    return undefined;
  }
}

function check_live_schema(schema: GraphQLSchema | undefined, options: drift_check_options): schema_check {
  if (schema === undefined) {
    return { findings: [to_finding(DRIFT_SEVERITY_WARN, DRIFT_MESSAGE.introspection_unavailable)], requires_full_build: false, live_surface: undefined };
  }
  const { current_queries, fallback_queries, committed_surface } = options;
  const live_surface = collect_used_surface(schema, current_queries.map(({ query_text }) => query_text));
  // A used field the live schema lacks already fails validation; one the queries merely dropped is no drift.
  const changes = committed_surface === undefined ? [] : compare_used_surfaces(committed_surface, live_surface).filter(({ severity }) => severity !== DRIFT_SEVERITY_FAIL);
  return {
    findings: [
      ...validate_query_texts(schema, current_queries),
      ...validate_query_texts(schema, fallback_queries).map(({ message }) => to_finding(DRIFT_SEVERITY_WARN, message)),
      ...(committed_surface === undefined ? [to_finding(DRIFT_SEVERITY_WARN, DRIFT_MESSAGE.missing_surface)] : []),
      ...changes,
    ],
    requires_full_build: changes.some(({ severity }) => severity === DRIFT_SEVERITY_WARN),
    live_surface,
  };
}

const changelog_answer_schema = anilist_page_answer_schema({
  [CHANGELOG_THREAD_COMMENTS_FIELD]: valibot.array(valibot.object({ [ANILIST_ENTITY_ID_FIELD]: changelog_comment_id_schema })),
});

async function read_newest_changelog_comment_id(pipeline: anilist_request_pipeline): Promise<number | undefined> {
  const { variant_ladder } = read_query_document(changelog_comment_document, [QUERY_VARIANT_LABEL_CURRENT]);
  const answered_data = await ask_anilist(pipeline, DRIFT_CHANGELOG_REQUEST_KIND, variant_ladder, { [CHANGELOG_THREAD_VARIABLE_NAME]: CHANGELOG_THREAD_ID });
  const answer = valibot.safeParse(changelog_answer_schema, answered_data);
  return answer.success ? answer.output[ANILIST_PAGE_FIELD][CHANGELOG_THREAD_COMMENTS_FIELD][0]?.[ANILIST_ENTITY_ID_FIELD] : undefined;
}

function check_changelog(comment_id: number | undefined, seen_comment_id: number): drift_finding[] {
  if (comment_id === undefined) {
    return [to_finding(DRIFT_SEVERITY_WARN, DRIFT_MESSAGE.unreadable_changelog)];
  }
  return comment_id > seen_comment_id ? [to_finding(DRIFT_SEVERITY_INFO, DRIFT_MESSAGE.new_changelog_comment)] : [];
}

function check_docs(commit_hash: string | undefined, seen_commit_hash: string): drift_finding[] {
  if (commit_hash === undefined) {
    return [to_finding(DRIFT_SEVERITY_WARN, DRIFT_MESSAGE.unreadable_docs)];
  }
  return commit_hash === seen_commit_hash ? [] : [to_finding(DRIFT_SEVERITY_INFO, DRIFT_MESSAGE.changed_docs)];
}

/** The drift check of architecture.md 17.4: live schema, changelog thread and documentation, one request after another. */
export async function run_api_drift_check(options: drift_check_options): Promise<drift_report> {
  const { pipeline, read_docs_commit_hash, seen } = options;
  const checked_schema = check_live_schema(await read_live_schema(pipeline), options);
  const changelog_comment_id = await read_newest_changelog_comment_id(pipeline);
  const docs_commit_hash = await read_docs_commit_hash();
  return {
    ...checked_schema,
    findings: [
      ...checked_schema.findings,
      ...check_changelog(changelog_comment_id, seen.changelog_comment_id),
      ...check_docs(docs_commit_hash, seen.docs_commit_hash),
    ],
    changelog_comment_id,
    docs_commit_hash,
  };
}
