import { describe, expect, test } from 'vitest';
import { MEDIA_TYPE, DEFAULT_SORT_DIRECTION, SORT_DIRECTION_ASCENDING, SORT_KEY_POPULARITY } from '../../../kernel';
import { filters_with, make_subject, REFERENCE_CONTEXT, set_choice } from './media_filter_subject_test_support';
import { create_default_media_filters } from './media_filter_defaults';
import { create_hidden_media_view, DEFAULT_HIDDEN_MEDIA_MODE } from './media_filter_hidden';
import { create_media_library_view, type media_library_view, type media_library_view_choices } from './media_library_view';
import { MEDIA_LIST_PAGE_SIZE } from './media_page_constants';

const FILTERED_OUT_ID = 1;
const HIDDEN_ID = 2;
const UNSEARCHED_ID = 3;
const LESS_POPULAR_ID = 4;
const MORE_POPULAR_ID = 5;
// Only the order of the popularity numbers matters.
const HIGHER_POPULARITY = 2;
const SEARCHED_TITLE = 'Frieren';
const EXCLUDED_GENRE = 'Horror';
const NO_SCORES = new Map();

function titled_subject(media_id: number, popularity: number, english = SEARCHED_TITLE, genres: readonly string[] = []) {
  return make_subject({ media_id, popularity, genres: [...genres], type: MEDIA_TYPE.anime, title: { romaji: null, english, native: null } });
}

const MIXED_SUBJECTS = [
  titled_subject(FILTERED_OUT_ID, 0, SEARCHED_TITLE, [EXCLUDED_GENRE]),
  titled_subject(HIDDEN_ID, 0),
  titled_subject(UNSEARCHED_ID, 0, 'Vinland Saga'),
  titled_subject(LESS_POPULAR_ID, 1),
  titled_subject(MORE_POPULAR_ID, HIGHER_POPULARITY),
];

function choices_with(changes: Partial<media_library_view_choices>): media_library_view_choices {
  return {
    category_hidden_view: create_hidden_media_view(DEFAULT_HIDDEN_MEDIA_MODE, []),
    active_filters: create_default_media_filters(),
    searched_text: '',
    sort_choice: { sort_key: SORT_KEY_POPULARITY, sort_direction: DEFAULT_SORT_DIRECTION },
    requested_page_index: 0,
    clock_context: REFERENCE_CONTEXT,
    ...changes,
  };
}

function summarize_view(view: media_library_view) {
  return { media_ids: view.shown_cards.map((card) => card.media_id), counts: [view.listed_count, view.page_count, view.shown_page_index] };
}

describe('the view of one category list', () => {
  test('applies the hidden view, the filters and the search, then sorts what is left', () => {
    const view = create_media_library_view(
      MIXED_SUBJECTS,
      NO_SCORES,
      choices_with({
        category_hidden_view: create_hidden_media_view(DEFAULT_HIDDEN_MEDIA_MODE, [HIDDEN_ID]),
        active_filters: filters_with({ genres: set_choice('exclude', [EXCLUDED_GENRE]) }),
        searched_text: SEARCHED_TITLE,
      }),
    );
    const shown_ids = [MORE_POPULAR_ID, LESS_POPULAR_ID];
    expect(summarize_view(view)).toEqual({ media_ids: shown_ids, counts: [shown_ids.length, 1, 0] });
  });

  const LONG_SUBJECTS = Array.from({ length: MEDIA_LIST_PAGE_SIZE + 1 }, (_unused, position) => titled_subject(position + 1, position));
  const LAST_SORTED_ID = LONG_SUBJECTS.length;

  test.each([
    ['the last page', 1],
    ['a page past the end', LONG_SUBJECTS.length],
  ])('shows the rest of a long list for %s', (case_name, requested_page_index) => {
    const view = create_media_library_view(LONG_SUBJECTS, NO_SCORES, choices_with({ requested_page_index, sort_choice: { sort_key: SORT_KEY_POPULARITY, sort_direction: SORT_DIRECTION_ASCENDING } }));
    // One full page, then one entry on the second and last page.
    expect(summarize_view(view), case_name).toEqual({ media_ids: [LAST_SORTED_ID], counts: [LONG_SUBJECTS.length, LONG_SUBJECTS.length - MEDIA_LIST_PAGE_SIZE + 1, 1] });
  });

  test('has no page for an empty list', () => {
    const view = create_media_library_view([], NO_SCORES, choices_with({ requested_page_index: 1 }));
    expect(view).toEqual({ shown_cards: [], listed_count: 0, page_count: 0, shown_page_index: 0 });
  });
});
