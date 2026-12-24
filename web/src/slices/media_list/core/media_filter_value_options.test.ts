import { describe, expect, test } from 'vitest';
import { MEDIA_TYPE_VALUES } from '../../../kernel';
import { USER_LIST_STATUS_VALUES } from '../../user_list';
import { USER_STATUS_NOT_ON_LIST } from './media_filter_constants';
import { make_studio, make_subject, make_tag } from './media_filter_subject_test_support';
import { list_set_filter_values } from './media_filter_value_options';

// The offered values do not depend on a tag's rank.
const ANY_TAG_RANK = 50;
const LIBRARY = [
  make_subject({ country_of_origin: 'KR', genres: ['Drama', 'Action'], tags: [make_tag('Robots', ANY_TAG_RANK)], studios: [make_studio('Bones', true)] }),
  make_subject({ genres: ['Action'], tags: [make_tag('Robots', ANY_TAG_RANK), make_tag('Magic', ANY_TAG_RANK)], studios: [make_studio('Ashi', false)] }),
];

describe('the values a set filter offers', () => {
  test('are the whole vocabulary for a fixed field, even with an empty library', () => {
    expect(list_set_filter_values('type', [])).toStrictEqual(MEDIA_TYPE_VALUES);
    expect(list_set_filter_values('user_status', [])).toStrictEqual([...USER_LIST_STATUS_VALUES, USER_STATUS_NOT_ON_LIST]);
  });

  test.each([
    { field_name: 'country_of_origin', offered: ['KR'] },
    { field_name: 'genres', offered: ['Action', 'Drama'] },
    { field_name: 'tags', offered: ['Magic', 'Robots'] },
    { field_name: 'tag_categories', offered: ['Theme'] },
    { field_name: 'studios', offered: ['Ashi', 'Bones'] },
  ] as const)('are each library value of $field_name once, in name order', ({ field_name, offered }) => {
    expect(list_set_filter_values(field_name, LIBRARY)).toStrictEqual(offered);
  });
});
