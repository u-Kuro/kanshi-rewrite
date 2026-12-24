import { SCORE_FLOOR } from './score_floor_constants';

/** The lowest and highest finite number of a list; with no finite number they are +Infinity and -Infinity. */
export type finite_extent = {
  readonly lowest: number;
  readonly highest: number;
};

/** The change that moves scores into the range: new score = score * scale + offset. */
type linear_map = {
  readonly scale: number;
  readonly offset: number;
};

const IDENTITY_MAP: linear_map = { scale: 1, offset: 0 };

export function finite_extent_of(scores: readonly number[]): finite_extent {
  let lowest = Number.POSITIVE_INFINITY;
  let highest = Number.NEGATIVE_INFINITY;
  for (const score of scores) {
    if (Number.isFinite(score)) {
      lowest = Math.min(lowest, score);
      highest = Math.max(highest, score);
    }
  }
  return { lowest, highest };
}

/** Squeezes a spread wider than the range, else shifts a spread that sticks out below the floor or above the maximum, else changes nothing. */
function linear_map_into_range(extent: finite_extent, range_maximum: number): linear_map {
  const available = range_maximum - SCORE_FLOOR;
  const span = extent.highest - extent.lowest;
  const is_mappable = Number.isFinite(span) && available > 0;
  if (!is_mappable) {
    return IDENTITY_MAP;
  }
  if (span > available) {
    const scale = available / span;
    return { scale, offset: SCORE_FLOOR - extent.lowest * scale };
  }
  if (extent.lowest < SCORE_FLOOR) {
    return { scale: 1, offset: SCORE_FLOOR - extent.lowest };
  }
  if (extent.highest > range_maximum) {
    return { scale: 1, offset: range_maximum - extent.highest };
  }
  return IDENTITY_MAP;
}

/** The scores moved into the range from SCORE_FLOOR to range_maximum (the old remapRecordsToScoreRange for one score column): the finite scores are squeezed or shifted as a whole, then each one is clamped into the range; a result that is still not finite (a NaN) becomes SCORE_FLOOR, +Infinity becomes the maximum. */
export function remap_scores_to_score_range(scores: readonly number[], range_maximum: number): readonly number[] {
  const { scale, offset } = linear_map_into_range(finite_extent_of(scores), range_maximum);
  return scores.map((score) => {
    const clamped = Math.min(Math.max(score * scale + offset, SCORE_FLOOR), range_maximum);
    return Number.isFinite(clamped) ? clamped : SCORE_FLOOR;
  });
}
