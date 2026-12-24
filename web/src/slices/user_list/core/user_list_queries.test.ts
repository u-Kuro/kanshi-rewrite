import { USER_LIST_QUERY, USER_UPDATED_AT_QUERY } from './user_list_queries';
import { USER_LIST_QUERY_VARIABLE, USER_UPDATED_AT_QUERY_VARIABLE } from './user_list_queries_constants';
import { QUERY_VARIANT_LABEL_CURRENT, type query_document } from '../../../kernel';
import { describe, expect, test } from 'vitest';

interface variable_row {
  readonly query_name: string;
  readonly query_text: string;
  readonly variable_name: string;
}

const updated_at_field = 'updatedAt';
const score_on_hundred_points = 'score(format: POINT_100)';

function joined_query_text(query: query_document): string {
  return query.variant_ladder.map((variant) => variant.query_text).join('\n');
}

function variable_rows_of(query_name: string, query_text: string, variable_names: readonly string[]): variable_row[] {
  return variable_names.map((variable_name) => ({ query_name, query_text, variable_name }));
}

const user_list_text = joined_query_text(USER_LIST_QUERY);
const user_updated_at_text = joined_query_text(USER_UPDATED_AT_QUERY);
const committed_queries: readonly (readonly [string, query_document])[] = [
  ['the user list query', USER_LIST_QUERY],
  ['the user updated-at query', USER_UPDATED_AT_QUERY],
];
const variable_rows: variable_row[] = [
  ...variable_rows_of('the user list query', user_list_text, Object.values(USER_LIST_QUERY_VARIABLE)),
  ...variable_rows_of('the user updated-at query', user_updated_at_text, Object.values(USER_UPDATED_AT_QUERY_VARIABLE)),
];
const wanted_user_list_parts = [
  score_on_hundred_points,
  'forceSingleCompletedList: true',
  'hasNextChunk',
  'isCustomList',
  updated_at_field,
];

describe('the committed user list queries', () => {
  test.each(committed_queries)('%s has a positive revision and one current_names variant that never degrades a run', (query_name, query) => {
    expect({
      query_name,
      has_positive_revision: query.query_revision > 0,
      variants: query.variant_ladder.map((variant) => [variant.variant_label, variant.degrades_run]),
    }).toEqual({ query_name, has_positive_revision: true, variants: [[QUERY_VARIANT_LABEL_CURRENT, false]] });
  });

  test.each(variable_rows)('$query_name declares and uses the variable $variable_name', ({ query_text, variable_name }) => {
    expect({
      variable_name,
      declared: query_text.includes(`$${variable_name}:`),
      used: query_text.includes(`: $${variable_name}`),
    }).toEqual({ variable_name, declared: true, used: true });
  });

  test.each(wanted_user_list_parts)('the user list query contains %s', (wanted_part) => {
    expect({ wanted_part, found: user_list_text.includes(wanted_part) }).toEqual({ wanted_part, found: true });
  });

  test('the user updated-at query asks the user and nothing else', () => {
    expect(user_updated_at_text).toContain('User(name: $userName)');
    expect(user_updated_at_text).toContain(updated_at_field);
    expect(user_updated_at_text).not.toContain('MediaListCollection');
  });
});
