import { mkdirSync } from 'node:fs';
import path from 'node:path';
import * as valibot from 'valibot';
import { list_query_variant_texts, QUERY_VARIANT_LABEL_CURRENT } from '../../../kernel';
import { fixture_plan_schema, record_fixtures, type fixture_recording, type fixture_recording_options } from '../core/fixture_recording';
import { read_json, read_text, write_json } from './contract_files';
import { FIXTURE_PLAN_FILE_NAME, FIXTURES_DIRECTORY_NAME, RECORDED_FIXTURE_SUFFIX } from './drift_cli_constants';

export interface fixture_files_options extends Pick<fixture_recording_options, 'pipeline' | 'user_name'> {
  readonly contracts_directory: string;
}

export interface fixture_files_summary extends Omit<fixture_recording, 'fixtures'> {
  readonly written_files: readonly string[];
}

export const read_fixture_plan = (contracts_directory: string) => valibot.parse(fixture_plan_schema, read_json(path.join(contracts_directory, FIXTURE_PLAN_FILE_NAME)));

export function read_current_query_text(contracts_directory: string, query_file: string): string {
  const variant_texts = new Map(list_query_variant_texts(read_text(path.join(contracts_directory, query_file))));
  const current_text = variant_texts.get(QUERY_VARIANT_LABEL_CURRENT);
  if (current_text === undefined) {
    throw new Error(`${query_file}: no ${QUERY_VARIANT_LABEL_CURRENT} variant`);
  }
  return current_text;
}

/** Asks everything in the plan and replaces each recorded fixture file atomically. */
export async function record_fixture_files({ contracts_directory, pipeline, user_name }: fixture_files_options): Promise<fixture_files_summary> {
  const { fixtures, skipped_cases, failed_cases } = await record_fixtures({
    pipeline,
    user_name,
    plan: read_fixture_plan(contracts_directory),
    read_current_query: (query_file) => read_current_query_text(contracts_directory, query_file),
  });
  const fixtures_directory = path.join(contracts_directory, FIXTURES_DIRECTORY_NAME);
  mkdirSync(fixtures_directory, { recursive: true });
  const written_files = [...fixtures].map(([fixture_name, cases]) => {
    const file_name = `${fixture_name}${RECORDED_FIXTURE_SUFFIX}`;
    write_json(path.join(fixtures_directory, file_name), cases);
    return file_name;
  });
  return { written_files, skipped_cases, failed_cases };
}
