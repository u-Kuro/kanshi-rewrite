import type { media_card_model } from './media_card_model';
import { create_media_card_model } from './media_card_model';
import type { media_filter_context } from './media_filter_context';
import type { media_filter_subject } from './media_filter_subject';
import type { hidden_media_view } from './media_filter_hidden';
import { select_media_list_subjects } from './media_filter_pipeline';
import type { media_filter_record } from './media_filter_record';
import { count_list_pages, select_list_page } from './media_list_page';
import type { media_sort_choice } from './media_sort_compare';
import { sort_media_subjects } from './media_sort_pipeline';
import type { media_sort_scores } from './media_sort_values_reader';
import { search_media_subjects } from './media_title_search';

/** Everything one category's list is chosen by. The caller holds these; nothing here is stored. */
export interface media_library_view_choices {
  readonly category_hidden_view: hidden_media_view;
  readonly active_filters: media_filter_record;
  readonly searched_text: string;
  readonly sort_choice: media_sort_choice;
  /** Counted from 0. */
  readonly requested_page_index: number;
  readonly clock_context: media_filter_context;
}

export interface media_library_view {
  readonly shown_cards: readonly media_card_model[];
  readonly listed_count: number;
  readonly page_count: number;
  /** The requested page, moved back to the last page when the list got shorter than it. 0 for an empty list. */
  readonly shown_page_index: number;
}

/** One page of one category's list. Sorting comes after filtering and search, so only the listed subjects are ordered. */
export function create_media_library_view(
  candidate_subjects: readonly media_filter_subject[],
  scores_by_media_id: ReadonlyMap<number, media_sort_scores>,
  view_choices: media_library_view_choices,
): media_library_view {
  const filtered_subjects = select_media_list_subjects(view_choices.active_filters, view_choices.category_hidden_view, candidate_subjects, view_choices.clock_context);
  const listed_subjects = sort_media_subjects(search_media_subjects(filtered_subjects, view_choices.searched_text), view_choices.sort_choice, scores_by_media_id);
  const page_count = count_list_pages(listed_subjects.length);
  const shown_page_index = Math.max(0, Math.min(view_choices.requested_page_index, page_count - 1));
  return {
    shown_cards: select_list_page(listed_subjects, shown_page_index).map((shown_subject) => create_media_card_model(shown_subject, view_choices.category_hidden_view)),
    listed_count: listed_subjects.length,
    page_count,
    shown_page_index,
  };
}
