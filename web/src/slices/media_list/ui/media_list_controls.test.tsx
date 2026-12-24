import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { resolve_label, type label_key, DEFAULT_SORT_DIRECTION, DEFAULT_SORT_KEY, SORT_DIRECTION_ASCENDING, SORT_KEY_TRENDING } from '../../../kernel';
import { find_labelled_button, mount_view, press_labelled_button, type mounted_view } from '../../../kernel/view/mounted_view_test_support';
import type { media_sort_choice } from '../core/media_sort_compare';
import { MediaListControls } from './media_list_controls';

const FIRST_CATEGORY = { category_id: 'first', name: 'Everything' };
const SECOND_CATEGORY = { category_id: 'second', name: 'Later' };
const SHOWN_SORT: media_sort_choice = { sort_key: DEFAULT_SORT_KEY, sort_direction: DEFAULT_SORT_DIRECTION };
const MIDDLE_PAGE_INDEX = 1;
const PAGE_COUNT = 3;

const chosen = {
  on_choose_category: vi.fn(),
  on_choose_sort: vi.fn(),
  on_search: vi.fn(),
  on_choose_page: vi.fn(),
};
let mounted: mounted_view;

function mount_controls(shown_page_index: number, page_count: number): HTMLElement {
  mounted = mount_view(() => (
    <MediaListControls
      categories={[FIRST_CATEGORY, SECOND_CATEGORY]}
      chosen_category_id={SECOND_CATEGORY.category_id}
      sort_choice={SHOWN_SORT}
      searched_text=""
      shown_page_index={shown_page_index}
      page_count={page_count}
      {...chosen}
    />
  ));
  return mounted.container_element;
}

function change_control(container_element: HTMLElement, control_label: label_key, value: string, event_name = 'change'): void {
  const control = container_element.querySelector<HTMLSelectElement | HTMLInputElement>(`[aria-label="${resolve_label(control_label)}"]`);
  if (control !== null) {
    control.value = value;
    control.dispatchEvent(new Event(event_name, { bubbles: true }));
    flush();
  }
}

describe('the list controls', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => mounted.dispose());

  test('show the chosen category and report another one', () => {
    const container_element = mount_controls(MIDDLE_PAGE_INDEX, PAGE_COUNT);
    expect(container_element.querySelector('select')?.value).toBe(SECOND_CATEGORY.category_id);
    change_control(container_element, 'categories', FIRST_CATEGORY.category_id);
    expect(chosen.on_choose_category).toHaveBeenCalledExactlyOnceWith(FIRST_CATEGORY.category_id);
  });

  test('report a new sort key, the turned direction and the searched text', () => {
    const container_element = mount_controls(MIDDLE_PAGE_INDEX, PAGE_COUNT);
    change_control(container_element, 'sort_by', SORT_KEY_TRENDING);
    press_labelled_button(container_element, 'sort_descending');
    change_control(container_element, 'search_titles', 'frieren', 'input');
    expect(chosen.on_choose_sort.mock.calls).toEqual([[{ ...SHOWN_SORT, sort_key: SORT_KEY_TRENDING }], [{ ...SHOWN_SORT, sort_direction: SORT_DIRECTION_ASCENDING }]]);
    expect(chosen.on_search).toHaveBeenCalledExactlyOnceWith('frieren');
  });

  test('step one page back and forward', () => {
    const container_element = mount_controls(MIDDLE_PAGE_INDEX, PAGE_COUNT);
    press_labelled_button(container_element, 'previous_page');
    press_labelled_button(container_element, 'next_page');
    expect(chosen.on_choose_page.mock.calls).toEqual([[MIDDLE_PAGE_INDEX - 1], [MIDDLE_PAGE_INDEX + 1]]);
  });

  test('offer no step for an empty list', () => {
    const container_element = mount_controls(0, 0);
    const step_buttons = [find_labelled_button(container_element, 'previous_page'), find_labelled_button(container_element, 'next_page')];
    expect(step_buttons.map((button) => button.disabled)).toEqual([true, true]);
    expect(container_element.querySelector('output')?.textContent).toBe('1 / 1');
  });
});
