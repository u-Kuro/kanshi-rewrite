//! The category record of the web app (`category_record.ts`).
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;

use rusqlite::ToSql;
use rusqlite::types::{FromSql, FromSqlError, FromSqlResult, ToSqlOutput, ValueRef};

use crate::kernel::contracts::{ContractViolation, NonEmptyText};
use crate::kernel::media_list_choices::{MediaFilterRecord, MediaSortChoice};
use crate::kernel::storage::stored_enum;
use crate::slices::catalog::MediaId;

pub type CategoryId = NonEmptyText;

/// Trimmed and never empty.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(try_from = "String", into = "String")]
pub struct CategoryName(NonEmptyText);

impl TryFrom<String> for CategoryName {
    type Error = ContractViolation;

    fn try_from(text: String) -> Result<Self, Self::Error> {
        Self::new(&text).ok_or(ContractViolation("a category name is empty"))
    }
}

impl From<CategoryName> for String {
    fn from(name: CategoryName) -> Self {
        name.as_str().to_owned()
    }
}

impl CategoryName {
    #[must_use]
    pub fn new(text: &str) -> Option<Self> {
        NonEmptyText::try_from(text.trim().to_owned()).ok().map(Self)
    }

    #[must_use]
    pub fn as_str(&self) -> &str {
        self.0.as_str()
    }
}

impl ToSql for CategoryName {
    fn to_sql(&self) -> rusqlite::Result<ToSqlOutput<'_>> {
        self.0.to_sql()
    }
}

impl FromSql for CategoryName {
    fn column_result(value: ValueRef<'_>) -> FromSqlResult<Self> {
        Self::new(value.as_str()?).ok_or(FromSqlError::InvalidType)
    }
}

stored_enum!(
    #[derive(Default)]
    HiddenMediaMode {
        #[default]
        HideHidden = "hide_hidden",
        ShowOnlyHidden = "show_only_hidden",
        ShowAll = "show_all",
    }
);

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CategoryRecord {
    pub category_id: CategoryId,
    pub name: CategoryName,
    pub position: u32,
    pub hidden_media_ids: BTreeSet<MediaId>,
    #[serde(default)]
    pub hidden_media_mode: HiddenMediaMode,
    /// `None` until the user chooses, so the defaults of the media list apply.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub media_filters: Option<Box<MediaFilterRecord>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sort_choice: Option<MediaSortChoice>,
}

/// What a new category takes over from the one it copies; the default starts an empty one.
#[derive(Debug, Clone, Default)]
pub struct CategoryCopiedFields {
    pub hidden_media_ids: BTreeSet<MediaId>,
    pub hidden_media_mode: HiddenMediaMode,
    pub media_filters: Option<Box<MediaFilterRecord>>,
    pub sort_choice: Option<MediaSortChoice>,
}

/// What one unhide action removed, so it can be undone.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct HiddenSnapshotEntry {
    pub category_id: CategoryId,
    pub hidden_media_ids: BTreeSet<MediaId>,
}

pub type HiddenSnapshot = Vec<HiddenSnapshotEntry>;
