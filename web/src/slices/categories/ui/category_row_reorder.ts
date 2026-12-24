import type { category_move_direction } from '../core/category_order_constants';

/** What one row needs to take part in reordering: whether it is the row being moved, which moves are possible, and the actions. */
export interface category_row_reorder {
  readonly is_active: boolean;
  readonly can_move_earlier: boolean;
  readonly can_move_later: boolean;
  readonly on_start: () => void;
  readonly on_finish: () => void;
  readonly on_move: (direction: category_move_direction) => Promise<void>;
}
