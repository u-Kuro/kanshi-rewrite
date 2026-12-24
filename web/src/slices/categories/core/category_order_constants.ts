const ADJACENT_STEP = 1;

export const CATEGORY_MOVE_DIRECTIONS = { earlier: 'earlier', later: 'later' } as const;

export type category_move_direction = (typeof CATEGORY_MOVE_DIRECTIONS)[keyof typeof CATEGORY_MOVE_DIRECTIONS];

/** How many list positions one move changes, by direction. */
export const CATEGORY_MOVE_STEPS: Readonly<Record<category_move_direction, number>> = {
  earlier: -ADJACENT_STEP,
  later: ADJACENT_STEP,
};
