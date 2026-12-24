/** A downward drag longer than this part of the drawer's height (one third) closes it. */
const CLOSING_DRAG_PARTS = 1 + 1 + 1;

/** The distance is positive downwards, so an upward drag never closes. */
export function drag_closes_drawer(dragged_distance: number, drawer_height: number): boolean {
  return dragged_distance > 0 && dragged_distance * CLOSING_DRAG_PARTS > drawer_height;
}
