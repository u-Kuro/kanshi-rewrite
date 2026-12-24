import type { algorithm_filter_record } from '../../algorithm_filter';
import type { category_record } from '../../categories';
import type { custom_dislike_record } from '../../custom_dislikes';
import type { settings_stored_entry } from '../../settings';

/** Everything a backup holds, read at one moment. Each set is already checked by the slice that owns it. */
export interface backup_snapshot {
  readonly categories: readonly category_record[];
  readonly custom_dislikes: readonly custom_dislike_record[];
  readonly feature_selections: readonly algorithm_filter_record[];
  readonly settings: readonly settings_stored_entry[];
}
