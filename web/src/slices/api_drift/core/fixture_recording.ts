import * as valibot from 'valibot';
import { plain_object_schema, text_keyed_schema } from '../../../kernel';
import type { anilist_request_pipeline } from '../../../kernel';
import { ask_anilist, current_query_ladder } from './anilist_question';
import { USER_NAME_PLACEHOLDER } from './drift_constants';

const fixture_case_schema = valibot.strictObject({ query_file: valibot.string(), variables: plain_object_schema });
/** contracts/anilist/fixture_requests.json: fixture name, then case name, then what to ask. */
export const fixture_plan_schema = text_keyed_schema(text_keyed_schema(fixture_case_schema));

export interface fixture_recording_options {
  readonly pipeline: anilist_request_pipeline;
  readonly plan: valibot.InferOutput<typeof fixture_plan_schema>;
  readonly read_current_query: (query_file: string) => string;
  /** Without a name, the cases that need one are skipped. */
  readonly user_name: string | undefined;
}

export interface fixture_recording {
  /** Fixture name to case name to the answered data. */
  readonly fixtures: ReadonlyMap<string, Readonly<Record<string, unknown>>>;
  readonly skipped_cases: readonly string[];
  readonly failed_cases: readonly string[];
}

function fill_user_name(variables: Readonly<Record<string, unknown>>, user_name: string | undefined): Readonly<Record<string, unknown>> | undefined {
  const entries = Object.entries(variables);
  if (user_name === undefined) {
    return entries.some(([, value]) => value === USER_NAME_PLACEHOLDER) ? undefined : variables;
  }
  return Object.fromEntries(entries.map(([variable_name, value]) => [variable_name, value === USER_NAME_PLACEHOLDER ? user_name : value]));
}

export async function record_fixtures({ pipeline, plan, read_current_query, user_name }: fixture_recording_options): Promise<fixture_recording> {
  const fixtures = new Map<string, Record<string, unknown>>();
  const skipped_cases: string[] = [];
  const failed_cases: string[] = [];
  for (const [fixture_name, fixture_cases] of Object.entries(plan)) {
    for (const [case_name, { query_file, variables }] of Object.entries(fixture_cases)) {
      const case_label = `${fixture_name}.${case_name}`;
      const query_variables = fill_user_name(variables, user_name);
      if (query_variables === undefined) {
        skipped_cases.push(case_label);
        continue;
      }
      const answered_data = await ask_anilist(pipeline, case_label, current_query_ladder(read_current_query(query_file)), query_variables);
      if (answered_data === undefined) {
        failed_cases.push(case_label);
      } else {
        fixtures.set(fixture_name, { ...fixtures.get(fixture_name), [case_name]: answered_data });
      }
    }
  }
  return { fixtures, skipped_cases, failed_cases };
}
