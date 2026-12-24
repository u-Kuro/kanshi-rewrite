import { MEDIA_LIST_PAGE_SIZE } from './media_page_constants';

export function count_list_pages(listed_count: number): number {
  return Math.ceil(listed_count / MEDIA_LIST_PAGE_SIZE);
}

/** The items of one page, counted from 0, as a new list; empty for a page past the end. */
export function select_list_page<listed_item>(listed_items: readonly listed_item[], page_index: number): readonly listed_item[] {
  const first_position = page_index * MEDIA_LIST_PAGE_SIZE;
  return listed_items.slice(first_position, first_position + MEDIA_LIST_PAGE_SIZE);
}
