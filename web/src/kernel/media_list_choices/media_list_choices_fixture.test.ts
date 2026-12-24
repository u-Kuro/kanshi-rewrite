import { describe, expect, test } from 'vitest';
import { load_fixture } from '../contracts/contract_fixtures_test_support';
import { create_default_media_filters } from './media_filter_defaults';
import { media_filter_record_schema } from './media_filter_record';
import { SORT_DIRECTIONS, SORT_KEYS } from './media_sort_choice_constants';
import * as valibot from 'valibot';

const web_choices_schema = valibot.strictObject({
  default_filters: media_filter_record_schema,
  sort_keys: valibot.array(valibot.picklist(SORT_KEYS)),
  sort_directions: valibot.array(valibot.picklist(SORT_DIRECTIONS)),
});

/** The Rust core reads the same file, so a change on either side fails a test. */
describe('shared media list choices fixture', () => {
  test('holds the default filters and every sort of the web', () => {
    expect(valibot.parse(web_choices_schema, load_fixture('web_media_list_choices.json'))).toStrictEqual({
      default_filters: create_default_media_filters(),
      sort_keys: [...SORT_KEYS],
      sort_directions: [...SORT_DIRECTIONS],
    });
  });
});
