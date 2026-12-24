import { describe, expect, it } from 'vitest';
import { UNRECOGNIZED_ENUM_VALUE } from '../../../kernel';
import { MINIMUM_COUNT } from './media_entry_constants';
import { VALID_MEDIA_DETAILS_RECORD, VALID_MEDIA_ENTRY_RECORD } from './media_entry_fixtures_test_support';
import { adapt_media_object } from './media_object_adapter';
import {
  ANILIST_ID_FIELD,
  MEDIA_ADAPTATION_KIND,
  RAW_COVER_FIELD,
  RAW_EDGE_FIELD,
  RAW_MEDIA_FIELD,
  RAW_TRAILER_FIELD,
  WHOLE_MEDIA_OBJECT_FIELD,
} from './media_object_adapter_constants';
import {
  RAW_MEDIA,
  adapt_expecting_success,
  adapt_with_changes,
  connection_of,
  raw_media_with,
  raw_media_without,
  raw_relation_edge,
} from './media_object_adapter_test_support';
import type { plain_object } from './media_raw_reading';

const EXTRA_KEY_NAME = 'siteUrl';
const EXTRA_KEY_VALUE = 'https://anilist.co/anime/1';
const UNKNOWN_SOURCE_TEXT = 'TELEPATHY';
const UNKNOWN_RELATION_TEXT = 'FRIEND';
const KNOWN_RELATION_TEXT = 'SIDE_STORY';
const RELATED_MEDIA_ID = 7;
const WEIGHTED_SCORE_ABOVE_MAXIMUM = 150;
const MONTH_THAT_DOES_NOT_EXIST = 99;

function with_extra_key(raw_object: plain_object): plain_object {
  return { ...raw_object, [EXTRA_KEY_NAME]: EXTRA_KEY_VALUE };
}

const RAW_MEDIA_WITH_EXTRA_KEYS = with_extra_key({
  ...RAW_MEDIA,
  [RAW_MEDIA_FIELD.title]: with_extra_key(VALID_MEDIA_ENTRY_RECORD.title),
  [RAW_MEDIA_FIELD.cover_image]: with_extra_key({ [RAW_COVER_FIELD.large]: VALID_MEDIA_ENTRY_RECORD.cover_image }),
  [RAW_MEDIA_FIELD.tags]: VALID_MEDIA_ENTRY_RECORD.tags.map(with_extra_key),
});

interface skipped_media_case {
  readonly description: string;
  readonly raw_media: plain_object;
  readonly failed_field_name: string;
  readonly media_id: number | null;
}

function skipped_entry_case(description: string, raw_media: plain_object, failed_field_name: string): skipped_media_case {
  return { description, raw_media, failed_field_name, media_id: VALID_MEDIA_ENTRY_RECORD.media_id };
}

function expect_entry_with(adapted: { readonly entry: unknown }, entry_changes: object): void {
  expect(adapted.entry).toEqual({ ...VALID_MEDIA_ENTRY_RECORD, ...entry_changes });
}

function expect_nothing_unrecognized(adapted: { readonly unrecognized_values: readonly unknown[] }): void {
  expect(adapted.unrecognized_values).toEqual([]);
}

function expect_skip(raw_media: unknown, failed_field_name: string, media_id: number | null): void {
  expect(adapt_media_object(raw_media)).toEqual({ adaptation_kind: MEDIA_ADAPTATION_KIND.skipped, failed_field_name, media_id });
}

function expect_single_relation(adapted: { readonly entry: { readonly relations: readonly unknown[] } }, relation_type: string): void {
  expect(adapted.entry.relations).toEqual([{ relation_type, related_media_id: RELATED_MEDIA_ID }]);
}

const UNKNOWN_ENUM_CASES = [
  { field_name: RAW_MEDIA_FIELD.type, raw_text: 'COMIC' },
  { field_name: RAW_MEDIA_FIELD.format, raw_text: 'HOLOGRAM' },
  { field_name: RAW_MEDIA_FIELD.release_status, raw_text: 'PAUSED_FOREVER' },
  { field_name: RAW_MEDIA_FIELD.source, raw_text: UNKNOWN_SOURCE_TEXT },
  { field_name: RAW_MEDIA_FIELD.season, raw_text: 'MONSOON' },
];

const SKIPPED_CASES: readonly skipped_media_case[] = [
  { description: 'the id is missing', raw_media: raw_media_without(ANILIST_ID_FIELD), failed_field_name: ANILIST_ID_FIELD, media_id: null },
  { description: 'the id is a text', raw_media: raw_media_with({ [ANILIST_ID_FIELD]: 'one' }), failed_field_name: ANILIST_ID_FIELD, media_id: null },
  skipped_entry_case('updatedAt is missing', raw_media_without(RAW_MEDIA_FIELD.updated_at), RAW_MEDIA_FIELD.updated_at),
  skipped_entry_case('the type is null', raw_media_with({ [RAW_MEDIA_FIELD.type]: null }), RAW_MEDIA_FIELD.type),
  skipped_entry_case('the cover image is missing', raw_media_without(RAW_MEDIA_FIELD.cover_image), RAW_MEDIA_FIELD.cover_image),
  skipped_entry_case(
    'the cover image is not https',
    raw_media_with({ [RAW_MEDIA_FIELD.cover_image]: { [RAW_COVER_FIELD.large]: 'http://example.com/cover.jpg' } }),
    RAW_MEDIA_FIELD.cover_image,
  ),
];

const FALLBACK_CASES = [
  {
    description: 'a text popularity becomes zero',
    changes: { [RAW_MEDIA_FIELD.popularity]: 'many' },
    entry_changes: { popularity: MINIMUM_COUNT },
  },
  {
    description: 'a weighted score above the maximum becomes null',
    changes: { [RAW_MEDIA_FIELD.weighted_score]: WEIGHTED_SCORE_ABOVE_MAXIMUM },
    entry_changes: { weighted_score: null },
  },
  {
    description: 'a month that does not exist becomes null and the other date parts stay',
    changes: { [RAW_MEDIA_FIELD.start_date]: { ...VALID_MEDIA_ENTRY_RECORD.start_date, month: MONTH_THAT_DOES_NOT_EXIST } },
    entry_changes: { start_date: { ...VALID_MEDIA_ENTRY_RECORD.start_date, month: null } },
  },
  {
    description: 'a genre that is not a text is dropped',
    changes: { [RAW_MEDIA_FIELD.genres]: [...VALID_MEDIA_ENTRY_RECORD.genres, null] },
    entry_changes: {},
  },
  {
    description: 'a tag without a rank is dropped',
    changes: { [RAW_MEDIA_FIELD.tags]: [...VALID_MEDIA_ENTRY_RECORD.tags, { name: 'Broken' }] },
    entry_changes: {},
  },
  {
    description: 'a text instead of the studios connection gives no studios',
    changes: { [RAW_MEDIA_FIELD.studios]: 'Sunrise' },
    entry_changes: { studios: [] },
  },
];

const TRAILER_CASES = [
  { description: 'a site outside the known sites', trailer: { [ANILIST_ID_FIELD]: 'abc', [RAW_TRAILER_FIELD.site]: 'vimeo' } },
  { description: 'no video id', trailer: { [RAW_TRAILER_FIELD.site]: 'youtube' } },
];

describe('adapt_media_object', () => {
  it('adapts a complete raw media object to the two strict records', () => {
    expect(adapt_expecting_success(RAW_MEDIA)).toEqual({
      adaptation_kind: MEDIA_ADAPTATION_KIND.adapted,
      entry: VALID_MEDIA_ENTRY_RECORD,
      details: VALID_MEDIA_DETAILS_RECORD,
      unrecognized_values: [],
    });
  });

  it('gives the same result when AniList adds keys (T2)', () => {
    expect(adapt_expecting_success(RAW_MEDIA_WITH_EXTRA_KEYS)).toEqual(adapt_expecting_success(RAW_MEDIA));
  });

  it('keeps the record with source UNRECOGNIZED when the source is unknown (T3)', () => {
    const adapted = adapt_with_changes({ [RAW_MEDIA_FIELD.source]: UNKNOWN_SOURCE_TEXT });
    expect_entry_with(adapted, { source: UNRECOGNIZED_ENUM_VALUE });
  });

  it.each(UNKNOWN_ENUM_CASES)('keeps the record and reports an unknown $field_name text', ({ field_name, raw_text }) => {
    const adapted = adapt_with_changes({ [field_name]: raw_text });
    expect(adapted.unrecognized_values).toEqual([{ field_name, raw_text }]);
  });

  it('keeps a media whose format is absent and whose status is null', () => {
    const adapted = adapt_expecting_success({ ...raw_media_without(RAW_MEDIA_FIELD.format), [RAW_MEDIA_FIELD.release_status]: null });
    expect_entry_with(adapted, { format: null, release_status: null });
    expect_nothing_unrecognized(adapted);
  });

  it.each(SKIPPED_CASES)('skips the record when $description', ({ raw_media, failed_field_name, media_id }) => {
    expect_skip(raw_media, failed_field_name, media_id);
  });

  it.each([null, 'a text', ['a list']])('skips a media object that is %j', (raw_media) => {
    expect_skip(raw_media, WHOLE_MEDIA_OBJECT_FIELD, null);
  });

  it.each(FALLBACK_CASES)('keeps the record when $description', ({ changes, entry_changes }) => {
    const adapted = adapt_with_changes(changes);
    expect_entry_with(adapted, entry_changes);
    expect(adapted.details).toEqual(VALID_MEDIA_DETAILS_RECORD);
    expect_nothing_unrecognized(adapted);
  });

  it.each(TRAILER_CASES)('makes the trailer null for $description', ({ trailer }) => {
    const adapted = adapt_with_changes({ [RAW_MEDIA_FIELD.trailer]: trailer });
    expect(adapted.details).toEqual({ ...VALID_MEDIA_DETAILS_RECORD, trailer: null });
    expect_entry_with(adapted, {});
  });

  it('keeps a relation type AniList added later as UNRECOGNIZED and reports it', () => {
    const adapted = adapt_with_changes({
      [RAW_MEDIA_FIELD.relations]: connection_of([raw_relation_edge(UNKNOWN_RELATION_TEXT, RELATED_MEDIA_ID)]),
    });
    expect_single_relation(adapted, UNRECOGNIZED_ENUM_VALUE);
    expect(adapted.unrecognized_values).toEqual([{ field_name: RAW_EDGE_FIELD.relation_type, raw_text: UNKNOWN_RELATION_TEXT }]);
  });

  it('drops a relation without a media id and keeps the others', () => {
    const relations = connection_of([raw_relation_edge(KNOWN_RELATION_TEXT, RELATED_MEDIA_ID), raw_relation_edge(KNOWN_RELATION_TEXT, null)]);
    const adapted = adapt_with_changes({ [RAW_MEDIA_FIELD.relations]: relations });
    expect_single_relation(adapted, KNOWN_RELATION_TEXT);
    expect_nothing_unrecognized(adapted);
  });
});
