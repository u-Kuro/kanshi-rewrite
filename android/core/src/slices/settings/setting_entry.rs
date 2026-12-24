//! The settings the app owns, with the names and values of the web's `known_settings_entries.ts`.
use serde::{Deserialize, Serialize};

use crate::kernel::storage::stored_enum;

stored_enum!(ColorScheme { System = "system", Light = "light", Dark = "dark" });

/// One setting: its name and a value of the type that name takes.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(
    tag = "entry_name",
    content = "value",
    rename_all = "snake_case",
    deny_unknown_fields
)]
pub enum SettingEntry {
    ColorScheme(ColorScheme),
    AutoUpdate(bool),
    AutoExport(bool),
}
