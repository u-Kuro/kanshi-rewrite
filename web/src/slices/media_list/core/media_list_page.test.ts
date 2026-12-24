import { describe, expect, test } from 'vitest';
import { count_list_pages, select_list_page } from './media_list_page';
import { MEDIA_LIST_PAGE_SIZE } from './media_page_constants';

const PARTIAL_PAGE_LENGTH = 5;
/** A list longer than one page by less than a page has this many, so it is also the first page index past its end. */
const LONG_LIST_PAGE_COUNT = 2;
const LONG_LIST: readonly number[] = Array.from({ length: MEDIA_LIST_PAGE_SIZE + PARTIAL_PAGE_LENGTH }, (_unused, position) => position);

describe('the pages of a list', () => {
  test.each([
    ['an empty list', 0, 0],
    ['a single item', 1, 1],
    ['exactly one page', MEDIA_LIST_PAGE_SIZE, 1],
    ['one item more than a page', MEDIA_LIST_PAGE_SIZE + 1, LONG_LIST_PAGE_COUNT],
  ])('are counted for %s', (case_name, listed_count, expected_page_count) => {
    expect(count_list_pages(listed_count), case_name).toBe(expected_page_count);
  });

  test('start with a full page and end with what is left', () => {
    expect(select_list_page(LONG_LIST, 0)).toEqual(LONG_LIST.slice(0, MEDIA_LIST_PAGE_SIZE));
    expect(select_list_page(LONG_LIST, 1)).toEqual(LONG_LIST.slice(-PARTIAL_PAGE_LENGTH));
  });

  test('are empty past the end and for an empty list', () => {
    expect([select_list_page(LONG_LIST, LONG_LIST_PAGE_COUNT), select_list_page([], 0)]).toEqual([[], []]);
  });
});
