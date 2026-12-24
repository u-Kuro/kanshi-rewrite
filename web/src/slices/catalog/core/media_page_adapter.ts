import * as valibot from 'valibot';
import { MEDIA_ADAPTATION_KIND } from './media_object_adapter_constants';
import { adapt_media_object } from './media_object_adapter';
import type { media_entry_record } from './media_entry_record';
import type { adapted_media_object } from './media_object_adapter';
import { FIRST_SKIPPED_MEDIA_ID_LIMIT, MEDIA_PAGE_ADAPTATION_KIND, RAW_PAGE_FIELD } from './media_page_adapter_constants';
import { plain_object_or_empty, plain_object_or_null } from './media_raw_reading';
import type { unrecognized_value_occurrence } from './media_raw_reading';

/** One enum text this app does not know, with how many media of the page carried it in that field. */
export interface unrecognized_value_count {
  readonly field_name: string;
  readonly raw_text: string;
  readonly count: number;
}

/** What the page adapter dropped or could not read. The page fetch logs it and the run report sums it (architecture 17.6, T3 and T8). */
export interface media_page_report {
  readonly null_entry_count: number;
  readonly invalid_entry_count: number;
  /** The ids of the first invalid entries that still had a readable id, at most FIRST_SKIPPED_MEDIA_ID_LIMIT. */
  readonly first_invalid_media_ids: readonly media_entry_record['media_id'][];
  readonly unrecognized_value_counts: readonly unrecognized_value_count[];
}

export interface usable_media_page {
  readonly page_kind: typeof MEDIA_PAGE_ADAPTATION_KIND.usable;
  readonly has_next_page: boolean;
  /** How many entries AniList sent, unreadable ones included. */
  readonly raw_entry_count: number;
  /** Every readable id, of skipped entries too, so a cursor or an exclusion list can move past them. */
  readonly received_media_ids: readonly media_entry_record['media_id'][];
  readonly entries: readonly adapted_media_object[];
  readonly report: media_page_report;
}

export interface unusable_media_page {
  readonly page_kind: typeof MEDIA_PAGE_ADAPTATION_KIND.unusable;
  /** The AniList name of the first page level field that is missing or invalid. */
  readonly failed_field_name: string;
}

export type media_page_adaptation = usable_media_page | unusable_media_page;

function unusable_page(failed_field_name: string): unusable_media_page {
  return { page_kind: MEDIA_PAGE_ADAPTATION_KIND.unusable, failed_field_name };
}

function count_unrecognized_values(occurrences: readonly unrecognized_value_occurrence[]): unrecognized_value_count[] {
  const counts = new Map<string, unrecognized_value_count>();
  for (const occurrence of occurrences) {
    const count_key = JSON.stringify([occurrence.field_name, occurrence.raw_text]);
    const previous_count = counts.get(count_key)?.count ?? 0;
    counts.set(count_key, { field_name: occurrence.field_name, raw_text: occurrence.raw_text, count: previous_count + 1 });
  }
  return [...counts.values()];
}

function adapt_entries(raw_entries: readonly unknown[], has_next_page: boolean): usable_media_page {
  const entries: adapted_media_object[] = [];
  const received_media_ids: media_entry_record['media_id'][] = [];
  const occurrences: unrecognized_value_occurrence[] = [];
  const first_invalid_media_ids: media_entry_record['media_id'][] = [];
  let null_entry_count = 0;
  let invalid_entry_count = 0;
  for (const raw_entry of raw_entries) {
    if (raw_entry === null || raw_entry === undefined) {
      null_entry_count += 1;
      continue;
    }
    const adaptation = adapt_media_object(raw_entry);
    if (adaptation.adaptation_kind === MEDIA_ADAPTATION_KIND.skipped) {
      invalid_entry_count += 1;
      if (adaptation.media_id !== null) {
        received_media_ids.push(adaptation.media_id);
      }
      if (adaptation.media_id !== null && first_invalid_media_ids.length < FIRST_SKIPPED_MEDIA_ID_LIMIT) {
        first_invalid_media_ids.push(adaptation.media_id);
      }
      continue;
    }
    entries.push(adaptation);
    received_media_ids.push(adaptation.entry.media_id);
    occurrences.push(...adaptation.unrecognized_values);
  }
  const report: media_page_report = {
    null_entry_count,
    invalid_entry_count,
    first_invalid_media_ids,
    unrecognized_value_counts: count_unrecognized_values(occurrences),
  };
  return { page_kind: MEDIA_PAGE_ADAPTATION_KIND.usable, has_next_page, raw_entry_count: raw_entries.length, received_media_ids, entries, report };
}

/**
 * Reads the data part of one AniList answer to the media page query (architecture 17.1). A page is unusable when Page, pageInfo.hasNextPage or
 * the media list is missing or of the wrong kind: the fetch then decides what to do. Inside a usable page a null entry and an entry that
 * adapt_media_object skips are dropped and counted, so one bad media never costs the other media of the page.
 */
export function adapt_media_page(raw_data: unknown): media_page_adaptation {
  const page = plain_object_or_null(plain_object_or_empty(raw_data)[RAW_PAGE_FIELD.page]);
  if (page === null) {
    return unusable_page(RAW_PAGE_FIELD.page);
  }
  const has_next_page = plain_object_or_empty(page[RAW_PAGE_FIELD.page_info])[RAW_PAGE_FIELD.has_next_page];
  if (!valibot.is(valibot.boolean(), has_next_page)) {
    return unusable_page(RAW_PAGE_FIELD.has_next_page);
  }
  const raw_entries: unknown = page[RAW_PAGE_FIELD.media];
  if (!Array.isArray(raw_entries)) {
    return unusable_page(RAW_PAGE_FIELD.media);
  }
  return adapt_entries(raw_entries, has_next_page);
}
