/** Added to the picked count and to the expected count of an item before they are divided, so an item with few titles stays near a lift of 1 (old LIFT_PRIOR). */
export const LIFT_PRIOR = 1;

/** How much the smaller of the two ranks of an item counts when items whose two ranks average the same are told apart (old 1e-4). */
export const RANK_TIE_BREAK_WEIGHT = 1e-4;

/** The pair selection that reads every pair of a base, whatever its band. */
export const ALL_PAIRS = null;
