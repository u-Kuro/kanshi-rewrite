import { MEDIA_FORMAT_VALUES, MEDIA_RELATION_TYPE_VALUES, MEDIA_RELEASE_STATUS_VALUES, MEDIA_SEASON_VALUES, MEDIA_SOURCE_VALUES, MEDIA_TYPE_VALUES } from '../../../kernel';
import type { media_entry_record } from '../../catalog';
import { USER_LIST_STATUS_VALUES } from '../../user_list';
import { RELATIVE_SEASONS, SHOWN_LIST_NON_CUSTOM_DISLIKED, SHOWN_LIST_NON_CUSTOM_SEMI_DISLIKED, USER_STATUS_NOT_ON_LIST } from './media_filter_constants';
import type { media_filter_subject } from './media_filter_subject';
import type { set_filter_field_name } from './media_filter_field_lists';

/** The set fields whose values are a closed vocabulary, offered whether or not the library holds them. */
const FIXED_VALUE_OPTIONS = {
  type: MEDIA_TYPE_VALUES,
  format: MEDIA_FORMAT_VALUES,
  release_status: MEDIA_RELEASE_STATUS_VALUES,
  season: MEDIA_SEASON_VALUES,
  relative_seasons: RELATIVE_SEASONS,
  source: MEDIA_SOURCE_VALUES,
  relation_types: MEDIA_RELATION_TYPE_VALUES,
  user_status: [...USER_LIST_STATUS_VALUES, USER_STATUS_NOT_ON_LIST],
  shown_list: [SHOWN_LIST_NON_CUSTOM_DISLIKED, SHOWN_LIST_NON_CUSTOM_SEMI_DISLIKED],
} satisfies Partial<Record<set_filter_field_name, readonly string[]>>;

type library_value_field_name = Exclude<set_filter_field_name, keyof typeof FIXED_VALUE_OPTIONS>;

type library_value_reader = (entry: media_entry_record) => string | readonly string[];

function read_each_tag(value_of: (tag: media_entry_record['tags'][number]) => string): library_value_reader {
  return (entry) => entry.tags.map(value_of);
}

/** The set fields whose values are whatever the library holds. */
const LIBRARY_VALUE_READERS: Readonly<Record<library_value_field_name, library_value_reader>> = {
  country_of_origin: (entry) => entry.country_of_origin ?? [],
  genres: (entry) => entry.genres,
  tags: read_each_tag((tag) => tag.name),
  tag_categories: read_each_tag((tag) => tag.category),
  studios: (entry) => entry.studios.map((studio) => studio.name),
};

function is_library_value_field(field_name: set_filter_field_name): field_name is library_value_field_name {
  return field_name in LIBRARY_VALUE_READERS;
}

/** The values a set filter offers. Library values come once each, in name order. */
export function list_set_filter_values(field_name: set_filter_field_name, subjects: readonly media_filter_subject[]): readonly string[] {
  if (!is_library_value_field(field_name)) {
    return FIXED_VALUE_OPTIONS[field_name];
  }
  const read_values = LIBRARY_VALUE_READERS[field_name];
  return [...new Set(subjects.flatMap((subject) => read_values(subject.entry)))].sort((left_value, right_value) => left_value.localeCompare(right_value));
}
