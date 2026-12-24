import { FIRST_CATEGORY_POSITION } from './categories_storage_constants';
import { CATEGORY_MOVE_STEPS } from './category_order_constants';
import type { category_move_direction } from './category_order_constants';

/** One move: which category, which way, and the ids in their current order. */
export interface category_move_request {
  readonly ordered_category_ids: readonly string[];
  readonly category_id: string;
  readonly direction: category_move_direction;
}

/** The list position one move reaches, or undefined when the category is unknown or already at that end. */
function movement_target_index(move_request: category_move_request): number | undefined {
  const source_index = move_request.ordered_category_ids.indexOf(move_request.category_id);
  if (source_index < FIRST_CATEGORY_POSITION) {
    return undefined;
  }
  const target_index = source_index + CATEGORY_MOVE_STEPS[move_request.direction];
  return target_index < FIRST_CATEGORY_POSITION || target_index >= move_request.ordered_category_ids.length ? undefined : target_index;
}

export function can_move_category(move_request: category_move_request): boolean {
  return movement_target_index(move_request) !== undefined;
}

/** The ids with one category moved one position; the same list comes back when the move is not possible. */
export function moved_category_ids(move_request: category_move_request): readonly string[] {
  const target_index = movement_target_index(move_request);
  if (target_index === undefined) {
    return move_request.ordered_category_ids;
  }
  const moved_ids = move_request.ordered_category_ids.filter((candidate_id) => candidate_id !== move_request.category_id);
  moved_ids.splice(target_index, 0, move_request.category_id);
  return moved_ids;
}
