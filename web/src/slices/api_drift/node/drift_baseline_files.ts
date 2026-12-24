import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import * as valibot from 'valibot';
import { list_query_variant_texts, QUERY_VARIANT_LABEL_CURRENT } from '../../../kernel';
import type { drift_check_options, drift_report } from '../core/drift_check';
import type { named_query_text } from '../core/drift_comparison';
import { DRIFT_FILE_FORMAT_VERSION } from '../core/drift_constants';
import { drift_seen_file_schema, used_surface_file_schema, type drift_seen_file } from '../core/drift_records';
import { read_json, read_text, write_json } from './contract_files';
import { DRIFT_SEEN_FILE_NAME, QUERY_FILE_SUFFIX, USED_SURFACE_FILE_NAME } from './drift_cli_constants';

export type drift_inputs = Pick<drift_check_options, 'current_queries' | 'fallback_queries' | 'committed_surface' | 'seen'>;

/** Every query text and what was committed about them. A missing used_surface.json is normal before the first live run. */
export function read_drift_inputs(contracts_directory: string): drift_inputs {
  const current_queries: named_query_text[] = [];
  const fallback_queries: named_query_text[] = [];
  for (const file_name of readdirSync(contracts_directory).filter((name) => name.endsWith(QUERY_FILE_SUFFIX))) {
    for (const [variant_label, query_text] of list_query_variant_texts(read_text(path.join(contracts_directory, file_name)))) {
      const queries = variant_label === QUERY_VARIANT_LABEL_CURRENT ? current_queries : fallback_queries;
      queries.push({ query_name: `${file_name}#${variant_label}`, query_text });
    }
  }
  const surface_path = path.join(contracts_directory, USED_SURFACE_FILE_NAME);
  return {
    current_queries,
    fallback_queries,
    committed_surface: existsSync(surface_path) ? valibot.parse(used_surface_file_schema, read_json(surface_path)) : undefined,
    seen: valibot.parse(drift_seen_file_schema, read_json(path.join(contracts_directory, DRIFT_SEEN_FILE_NAME))),
  };
}

/** Accepts what could be read live; anything unreadable keeps what was committed before. Each file is replaced atomically. */
export function write_drift_baseline(contracts_directory: string, earlier_seen: drift_seen_file, report: drift_report): void {
  if (report.live_surface !== undefined) {
    write_json(path.join(contracts_directory, USED_SURFACE_FILE_NAME), { format_version: DRIFT_FILE_FORMAT_VERSION, ...report.live_surface });
  }
  write_json(path.join(contracts_directory, DRIFT_SEEN_FILE_NAME), {
    format_version: DRIFT_FILE_FORMAT_VERSION,
    changelog_comment_id: report.changelog_comment_id ?? earlier_seen.changelog_comment_id,
    docs_commit_hash: report.docs_commit_hash ?? earlier_seen.docs_commit_hash,
  });
}
