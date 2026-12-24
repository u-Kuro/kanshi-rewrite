import { describe, expect, test } from 'vitest';
import { create_default_media_filters } from './media_filter_defaults';
import { media_filter_record_schema, type media_filter_field_name } from './media_filter_record';
import {
  ACTIVE_NUMBER_CONDITION,
  ACTIVE_SET_CONDITION,
  ACTIVE_SWITCH_CONDITION,
  ACTIVE_TEXT_CONDITION,
  default_filters_with,
  default_filters_without,
  does_condition_pass_samples,
  is_media_filter_record_accepted,
  list_default_conditions,
  round_trip_media_filters,
} from './media_filter_test_support';

interface record_case {
  readonly label: string;
  readonly candidate: unknown;
  readonly is_accepted: boolean;
}

const SURPLUS_FACET_NAME = 'fixture surplus facet';
const UNKNOWN_STUDIO_ROLE_NAME = 'fixture unknown studio role';
const LEFT_OUT_FIELD_NAME: media_filter_field_name = 'user_status';
const CHANGED_VALUE = 'fixture changed value';

const RECORD_CASES: readonly record_case[] = [
  { label: 'the default record is accepted', candidate: create_default_media_filters(), is_accepted: true },
  { label: 'an active set condition in the genres facet is accepted', candidate: default_filters_with({ genres: ACTIVE_SET_CONDITION }), is_accepted: true },
  { label: 'an active number condition in the episodes facet is accepted', candidate: default_filters_with({ episodes: ACTIVE_NUMBER_CONDITION }), is_accepted: true },
  { label: 'an active switch condition in the licensed facet is accepted', candidate: default_filters_with({ licensed: ACTIVE_SWITCH_CONDITION }), is_accepted: true },
  { label: 'an active text condition in the title facet is accepted', candidate: default_filters_with({ title: ACTIVE_TEXT_CONDITION }), is_accepted: true },
  { label: 'an extra facet is rejected', candidate: default_filters_with({ [SURPLUS_FACET_NAME]: ACTIVE_SWITCH_CONDITION }), is_accepted: false },
  { label: 'a missing facet is rejected', candidate: default_filters_without(LEFT_OUT_FIELD_NAME), is_accepted: false },
  { label: 'a number condition in a set facet is rejected', candidate: default_filters_with({ genres: ACTIVE_NUMBER_CONDITION }), is_accepted: false },
  { label: 'a set condition in a text facet is rejected', candidate: default_filters_with({ title: ACTIVE_SET_CONDITION }), is_accepted: false },
  { label: 'an unknown studio role is rejected', candidate: default_filters_with({ studio_role: UNKNOWN_STUDIO_ROLE_NAME }), is_accepted: false },
];

describe('media filter record', () => {
  test.each(RECORD_CASES)('$label', ({ candidate, is_accepted }) => {
    expect(is_media_filter_record_accepted(candidate)).toBe(is_accepted);
  });

  test('a JSON round trip of the default record gives the same record', () => {
    const default_filters = create_default_media_filters();
    expect(round_trip_media_filters(default_filters)).toEqual(default_filters);
  });

  test('the default record has exactly the facets of the schema', () => {
    expect(Object.keys(create_default_media_filters()).sort()).toEqual(Object.keys(media_filter_record_schema.entries).sort());
  });

  test('every call of the default function returns new objects', () => {
    const first_filters = create_default_media_filters();
    const second_filters = create_default_media_filters();
    first_filters.genres.values.push(CHANGED_VALUE);
    expect(first_filters.genres).not.toBe(second_filters.genres);
    expect(second_filters.genres.values).toEqual([]);
  });

  test('every condition of the default record passes a missing value and a present value', () => {
    const default_conditions = list_default_conditions();
    expect(default_conditions.length).toBeGreaterThan(0);
    expect(default_conditions.every(does_condition_pass_samples)).toBe(true);
  });
});
