//! The user's settings.
mod setting_entry;
mod setting_store;
mod setting_tables;

#[cfg(test)]
mod setting_store_tests;

pub use setting_entry::{ColorScheme, SettingEntry};
pub use setting_store::{read_setting_entries, replace_setting_entries};
pub use setting_tables::create_setting_tables;
