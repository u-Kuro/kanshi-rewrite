import { expect, test } from 'vitest';
import { create_default_media_filters } from './media_filter_defaults';
import { NUMBER_FILTER_FIELD_NAMES, SET_FILTER_FIELD_NAMES, SWITCH_FILTER_FIELD_NAMES } from './media_filter_field_lists';

// The title is searched by text, so it is not a set, number or switch condition.
const FIELDS_WITHOUT_LISTED_KIND = ['title'];

test('lists every filter field under exactly one kind', () => {
  const listed_names = [...SET_FILTER_FIELD_NAMES, ...NUMBER_FILTER_FIELD_NAMES, ...SWITCH_FILTER_FIELD_NAMES, ...FIELDS_WITHOUT_LISTED_KIND];
  expect([...listed_names].sort()).toStrictEqual(Object.keys(create_default_media_filters()).sort());
});
