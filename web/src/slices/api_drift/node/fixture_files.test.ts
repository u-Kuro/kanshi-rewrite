// @vitest-environment node
import { cpSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Kind, parse } from 'graphql';
import type { VariableDefinitionNode } from 'graphql';
import { describe, expect, it } from 'vitest';
import { make_temporary_directory, remove_temporary_directory } from '../../../../../tools/test/temporary_directory_test_support.mjs';
import { create_fetch_anilist_pipeline } from '../../../kernel';
import { create_data_body, create_fake_timeline } from '../../../kernel/anilist_request/anilist_request_test_support';
import { answer_with } from '../../../kernel/connectivity/answering_fetch_test_support';
import { COMMITTED_CONTRACTS_DIRECTORY } from './contracts_directory_test_support';
import { read_current_query_text, read_fixture_plan, record_fixture_files } from './fixture_files';

const ANSWERED_DATA = { answered: true };

const variable_names = (definitions: readonly VariableDefinitionNode[]) => definitions.map(({ variable }) => variable.name.value);

/** Records from a stand-in server into a copy of the committed contracts. */
async function record_into_copy(user_name: string | undefined) {
  const directory = await make_temporary_directory('fixtures-');
  try {
    cpSync(COMMITTED_CONTRACTS_DIRECTORY, directory, { recursive: true });
    const pipeline = create_fetch_anilist_pipeline(create_fake_timeline(0), answer_with(create_data_body(ANSWERED_DATA)));
    const summary = await record_fixture_files({ contracts_directory: directory, pipeline, user_name });
    const media_page: unknown = JSON.parse(readFileSync(path.join(directory, 'fixtures', 'media_page.recorded.json'), 'utf8'));
    return { summary, media_page };
  } finally {
    await remove_temporary_directory(directory);
  }
}

describe('fixture recorder', () => {
  it('writes one file per fixture and skips what needs a user name', async () => {
    const { summary, media_page } = await record_into_copy(undefined);
    expect(media_page).toEqual({ anime: ANSWERED_DATA, manga: ANSWERED_DATA });
    expect(summary.failed_cases).toEqual([]);
    expect(summary.skipped_cases).toEqual(['user_list.anime', 'user_updated_at.named']);
    expect(summary.written_files).toContain('entry_refresh.recorded.json');
  });

  it('asks for the named user too', async () => {
    const { summary } = await record_into_copy('sample');
    expect(summary.skipped_cases).toEqual([]);
    expect(summary.written_files).toContain('user_list.recorded.json');
  });

  it('gives every query the variables it declares', () => {
    for (const [fixture_name, fixture_cases] of Object.entries(read_fixture_plan(COMMITTED_CONTRACTS_DIRECTORY))) {
      for (const { query_file, variables } of Object.values(fixture_cases)) {
        const declared = parse(read_current_query_text(COMMITTED_CONTRACTS_DIRECTORY, query_file)).definitions.flatMap((definition) =>
          definition.kind === Kind.OPERATION_DEFINITION ? (definition.variableDefinitions ?? []) : [],
        );
        const required_names = variable_names(declared.filter(({ type, defaultValue: default_value }) => type.kind === Kind.NON_NULL_TYPE && !default_value));
        expect(Object.keys(variables), fixture_name).toEqual(expect.arrayContaining(required_names));
        expect(variable_names(declared), fixture_name).toEqual(expect.arrayContaining(Object.keys(variables)));
      }
    }
  });
});
