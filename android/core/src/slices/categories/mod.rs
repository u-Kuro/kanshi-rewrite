//! The user's categories: names, order and the media hidden in each.
mod category_record;
mod category_store;
mod category_tables;

#[cfg(test)]
mod category_store_tests;

pub use category_record::{
    CategoryCopiedFields, CategoryId, CategoryName, CategoryRecord, HiddenMediaMode, HiddenSnapshot,
    HiddenSnapshotEntry,
};
pub use category_store::{
    CategoryStoreError, add_category, delete_category, ensure_category_list, hide_media_in_category,
    read_category_list, read_category_records, rename_category, reorder_categories, replace_category_records,
    restore_hidden_snapshot, set_category_hidden_media_mode, set_category_media_filters, set_category_sort_choice,
    show_media_in_category, unhide_all_in_category, unhide_everything,
};
pub use category_tables::create_category_tables;
