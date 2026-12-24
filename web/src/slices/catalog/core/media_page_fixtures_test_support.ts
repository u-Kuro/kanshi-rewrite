import { load_fixture } from '../../../kernel/contracts/contract_fixtures_test_support';
import { unknown_list_schema } from '../../../kernel';
import * as valibot from 'valibot';
import { RAW_PAGE_FIELD } from './media_page_adapter_constants';
import type { plain_object } from './media_raw_reading';
import { ANILIST_ID_FIELD } from './media_object_adapter_constants';
import { page_of_media_schema } from './media_raw_reading';

export function raw_data_with_page(raw_page: unknown): plain_object {
  return { [RAW_PAGE_FIELD.page]: raw_page };
}

export function raw_data_of_page(has_next_page: unknown, raw_entries: unknown): plain_object {
  return raw_data_with_page({
    [RAW_PAGE_FIELD.page_info]: { [RAW_PAGE_FIELD.has_next_page]: has_next_page },
    [RAW_PAGE_FIELD.media]: raw_entries,
  });
}

export function adapted_media_ids(adapted_entries: readonly { readonly entry: { readonly media_id: number } }[]): number[] {
  return adapted_entries.map((adapted) => adapted.entry.media_id);
}

const mixed_page_schema = page_of_media_schema(unknown_list_schema);
const raw_mixed_media_list = valibot.parse(mixed_page_schema, load_fixture('media_page_mixed.handwritten.json'))[RAW_PAGE_FIELD.page][
  RAW_PAGE_FIELD.media
];
const raw_media_id_schema = valibot.object({ [ANILIST_ID_FIELD]: valibot.number() });

export function raw_mixed_media_with_id(media_id: number): unknown {
  const matching_media = raw_mixed_media_list.find((raw_media) => valibot.is(raw_media_id_schema, raw_media) && raw_media.id === media_id);
  if (matching_media === undefined) {
    throw new Error(`the mixed fixture has no media with id ${String(media_id)}`);
  }
  return matching_media;
}
