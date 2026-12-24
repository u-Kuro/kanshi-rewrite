export {
  add_category,
  categories_storage_error,
  create_categories_stores,
  delete_category,
  ensure_category_list,
  hide_media_in_category,
  read_category_list,
  read_category_records_in_transaction,
  rename_category,
  reorder_categories,
  replace_category_records_in_transaction,
  restore_hidden_snapshot,
  set_category_hidden_media_mode,
  set_category_media_filters,
  set_category_sort_choice,
  show_media_in_category,
  unhide_all_in_category,
  unhide_everything,
} from './browser/categories_store';
export type { add_category_options, hidden_snapshot, hidden_snapshot_entry } from './browser/categories_store';
export { CATEGORY_RECORDS_STORE_NAME, MINIMUM_CATEGORY_COUNT } from './core/categories_storage_constants';
export { category_record_schema } from './core/category_record';
export type { category_record } from './core/category_record';
