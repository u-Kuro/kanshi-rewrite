import { load_fixture } from '../../../kernel/contracts/contract_fixtures_test_support';
import { describe, expect, it } from 'vitest';
import { ANILIST_ID_FIELD, RAW_MEDIA_FIELD } from './media_object_adapter_constants';
import { adapt_media_page } from './media_page_adapter';
import type { media_page_adaptation, usable_media_page } from './media_page_adapter';
import { FIRST_SKIPPED_MEDIA_ID_LIMIT, MEDIA_PAGE_ADAPTATION_KIND, RAW_PAGE_FIELD } from './media_page_adapter_constants';
import { raw_data_of_page, raw_data_with_page, adapted_media_ids } from './media_page_fixtures_test_support';
import { EMPTY_MEDIA_PAGE_REPORT } from './media_page_fetch_constants';

const MIXED_PAGE_FIXTURE_FILE = 'media_page_mixed.handwritten.json';

function usable_page_of(raw_data: unknown): usable_media_page {
  const adaptation = adapt_media_page(raw_data);
  if (adaptation.page_kind === MEDIA_PAGE_ADAPTATION_KIND.usable) {
    return adaptation;
  }
  throw new Error(`the page is unusable: ${adaptation.failed_field_name}`);
}

function failed_field_of(raw_data: unknown): string | null {
  const adaptation: media_page_adaptation = adapt_media_page(raw_data);
  return adaptation.page_kind === MEDIA_PAGE_ADAPTATION_KIND.unusable ? adaptation.failed_field_name : null;
}

/** The ids of media_page_mixed.handwritten.json: the first readable media has the source ORIGINAL, the other two have TELEPATHY. */
const MIXED_MEDIA_ID = {
  first_readable: 1,
  second_readable: 3,
  third_readable: 4,
  first_invalid: 2,
  second_invalid: 5,
  third_invalid: 6,
  fourth_invalid: 7,
} as const;
const READABLE_MIXED_MEDIA_IDS = [MIXED_MEDIA_ID.first_readable, MIXED_MEDIA_ID.second_readable, MIXED_MEDIA_ID.third_readable];
const INVALID_MIXED_MEDIA_IDS = [
  MIXED_MEDIA_ID.first_invalid,
  MIXED_MEDIA_ID.second_invalid,
  MIXED_MEDIA_ID.third_invalid,
  MIXED_MEDIA_ID.fourth_invalid,
];
const INVALID_MIXED_ENTRY_COUNT = INVALID_MIXED_MEDIA_IDS.length + 1;
const UNKNOWN_MIXED_SOURCE_COUNT = READABLE_MIXED_MEDIA_IDS.length - 1;
const BARE_NUMBER_ENTRY = 7;

describe('adapt_media_page on the mixed handwritten page', () => {
  const mixed_page = usable_page_of(load_fixture(MIXED_PAGE_FIXTURE_FILE));

  it('keeps the readable media in their page order', () => {
    expect(adapted_media_ids(mixed_page.entries)).toEqual(READABLE_MIXED_MEDIA_IDS);
  });

  it('passes the next page flag of pageInfo on', () => {
    expect(mixed_page.has_next_page).toBe(true);
  });

  it('counts the null entry', () => {
    expect(mixed_page.report.null_entry_count).toBe(1);
  });

  it('counts every entry with a missing or invalid required field, also the one without an id', () => {
    expect(mixed_page.report.invalid_entry_count).toBe(INVALID_MIXED_ENTRY_COUNT);
  });

  it('names the readable ids of the invalid entries up to the limit', () => {
    expect(mixed_page.report.first_invalid_media_ids).toEqual(INVALID_MIXED_MEDIA_IDS.slice(0, FIRST_SKIPPED_MEDIA_ID_LIMIT));
  });

  it('counts an unknown source once per text with the number of media that carry it', () => {
    expect(mixed_page.report.unrecognized_value_counts).toEqual([
      { field_name: RAW_MEDIA_FIELD.source, raw_text: 'TELEPATHY', count: UNKNOWN_MIXED_SOURCE_COUNT },
    ]);
  });
});

describe('adapt_media_page on handwritten edge pages', () => {
  it('gives an empty report for a page without media', () => {
    const empty_page = usable_page_of(raw_data_of_page(false, []));
    expect(empty_page.has_next_page).toBe(false);
    expect(empty_page.entries).toEqual([]);
    expect(empty_page.report).toEqual(EMPTY_MEDIA_PAGE_REPORT);
  });

  it('counts an entry that is not an object as invalid without an id', () => {
    const bare_entries = [BARE_NUMBER_ENTRY, 'text'];
    const page_with_bare_values = usable_page_of(raw_data_of_page(false, bare_entries));
    expect(page_with_bare_values.report.invalid_entry_count).toBe(bare_entries.length);
    expect(page_with_bare_values.report.first_invalid_media_ids).toEqual([]);
  });

  it('keeps counting invalid entries after it stopped naming their ids at the limit', () => {
    const invalid_entry_ids = Array.from({ length: FIRST_SKIPPED_MEDIA_ID_LIMIT + 1 }, (_, entry_index) => entry_index + 1);
    const page_over_the_limit = usable_page_of(raw_data_of_page(false, invalid_entry_ids.map((entry_id) => ({ [ANILIST_ID_FIELD]: entry_id }))));
    expect(page_over_the_limit.report.invalid_entry_count).toBe(invalid_entry_ids.length);
    expect(page_over_the_limit.report.first_invalid_media_ids).toEqual(invalid_entry_ids.slice(0, FIRST_SKIPPED_MEDIA_ID_LIMIT));
  });

  it.each<[string, unknown, string]>([
    ['the data is null', null, RAW_PAGE_FIELD.page],
    ['Page is null', raw_data_with_page(null), RAW_PAGE_FIELD.page],
    ['hasNextPage is missing', raw_data_with_page({ [RAW_PAGE_FIELD.media]: [] }), RAW_PAGE_FIELD.has_next_page],
    ['hasNextPage is a text', raw_data_of_page('true', []), RAW_PAGE_FIELD.has_next_page],
    ['media is not a list', raw_data_of_page(false, null), RAW_PAGE_FIELD.media],
  ])('is unusable when %s', (_, raw_data, expected_field_name) => {
    expect(failed_field_of(raw_data)).toBe(expected_field_name);
  });
});
