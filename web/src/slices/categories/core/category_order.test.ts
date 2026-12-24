import { describe, expect, it } from 'vitest';
import { can_move_category, moved_category_ids } from './category_order';
import { CATEGORY_MOVE_DIRECTIONS } from './category_order_constants';
import type { category_move_direction } from './category_order_constants';

const FIRST_ID = 'category_first';
const SECOND_ID = 'category_second';
const THIRD_ID = 'category_third';
const FOURTH_ID = 'category_fourth';
const UNKNOWN_ID = 'category_unknown';
const ORDERED_IDS: readonly string[] = [FIRST_ID, SECOND_ID, THIRD_ID, FOURTH_ID];

interface move_case {
  readonly title: string;
  readonly category_id: string;
  readonly direction: category_move_direction;
  /** The very list ORDERED_IDS when the move is not possible, so the test can tell the two outcomes apart. */
  readonly expected_ids: readonly string[];
}

const MOVE_CASES: readonly move_case[] = [
  { title: 'moves the first category later', category_id: FIRST_ID, direction: CATEGORY_MOVE_DIRECTIONS.later, expected_ids: [SECOND_ID, FIRST_ID, THIRD_ID, FOURTH_ID] },
  { title: 'moves the last category earlier', category_id: FOURTH_ID, direction: CATEGORY_MOVE_DIRECTIONS.earlier, expected_ids: [FIRST_ID, SECOND_ID, FOURTH_ID, THIRD_ID] },
  { title: 'moves a middle category later', category_id: SECOND_ID, direction: CATEGORY_MOVE_DIRECTIONS.later, expected_ids: [FIRST_ID, THIRD_ID, SECOND_ID, FOURTH_ID] },
  { title: 'keeps the first category when it moves earlier', category_id: FIRST_ID, direction: CATEGORY_MOVE_DIRECTIONS.earlier, expected_ids: ORDERED_IDS },
  { title: 'keeps the last category when it moves later', category_id: FOURTH_ID, direction: CATEGORY_MOVE_DIRECTIONS.later, expected_ids: ORDERED_IDS },
  { title: 'keeps the order for an unknown category', category_id: UNKNOWN_ID, direction: CATEGORY_MOVE_DIRECTIONS.later, expected_ids: ORDERED_IDS },
];

describe('category order', () => {
  it.each(MOVE_CASES)('$title', ({ category_id, direction, expected_ids }) => {
    const move_request = { ordered_category_ids: ORDERED_IDS, category_id, direction };
    expect(moved_category_ids(move_request)).toEqual(expected_ids);
    expect(can_move_category(move_request)).toBe(expected_ids !== ORDERED_IDS);
  });

  it('never changes the list it was given', () => {
    moved_category_ids({ ordered_category_ids: ORDERED_IDS, category_id: FIRST_ID, direction: CATEGORY_MOVE_DIRECTIONS.later });
    expect(ORDERED_IDS).toEqual([FIRST_ID, SECOND_ID, THIRD_ID, FOURTH_ID]);
  });
});
