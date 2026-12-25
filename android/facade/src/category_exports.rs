//! The category calls of the lists screen.
use kanshi_core::slices::catalog::MediaId;
use kanshi_core::slices::categories::{
    self, CategoryCopiedFields, CategoryId, CategoryName, CategoryRecord, CategoryStoreError, HiddenMediaMode,
    HiddenSnapshotEntry,
};
use rusqlite::Connection;

use crate::core_facade::KanshiCore;
use crate::facade_error::{FacadeError, invalid_argument};

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum CategoryHiddenMode {
    HideHidden,
    ShowOnlyHidden,
    ShowAll,
}

impl From<CategoryHiddenMode> for HiddenMediaMode {
    fn from(mode: CategoryHiddenMode) -> Self {
        match mode {
            CategoryHiddenMode::HideHidden => Self::HideHidden,
            CategoryHiddenMode::ShowOnlyHidden => Self::ShowOnlyHidden,
            CategoryHiddenMode::ShowAll => Self::ShowAll,
        }
    }
}

impl From<HiddenMediaMode> for CategoryHiddenMode {
    fn from(mode: HiddenMediaMode) -> Self {
        match mode {
            HiddenMediaMode::HideHidden => Self::HideHidden,
            HiddenMediaMode::ShowOnlyHidden => Self::ShowOnlyHidden,
            HiddenMediaMode::ShowAll => Self::ShowAll,
        }
    }
}

/// Why a category change was refused; the app words its own message from it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum CategoryRefusal {
    UnknownCategory,
    DuplicateCategory,
    LastCategory,
    ReorderMismatch,
}

impl From<CategoryStoreError> for FacadeError {
    fn from(error: CategoryStoreError) -> Self {
        let refusal = match error {
            CategoryStoreError::Database(database_error) => return database_error.into(),
            CategoryStoreError::UnknownCategory => CategoryRefusal::UnknownCategory,
            CategoryStoreError::DuplicateCategory => CategoryRefusal::DuplicateCategory,
            CategoryStoreError::LastCategory => CategoryRefusal::LastCategory,
            CategoryStoreError::ReorderMismatch => CategoryRefusal::ReorderMismatch,
        };
        Self::CategoryRefused { refusal }
    }
}

/// Filters and sort join this record with the filter panel.
#[derive(Debug, uniffi::Record)]
pub struct CategoryListItem {
    pub category_id: String,
    pub name: String,
    pub position: u32,
    pub hidden_media_ids: Vec<u32>,
    pub hidden_media_mode: CategoryHiddenMode,
}

impl From<CategoryRecord> for CategoryListItem {
    fn from(record: CategoryRecord) -> Self {
        Self {
            category_id: record.category_id.as_str().to_owned(),
            name: record.name.as_str().to_owned(),
            position: record.position,
            hidden_media_ids: record.hidden_media_ids.into_iter().map(MediaId::get).collect(),
            hidden_media_mode: record.hidden_media_mode.into(),
        }
    }
}

/// What one unhide action removed from one category, so it can be undone.
#[derive(Debug, uniffi::Record)]
pub struct CategoryHiddenEntry {
    pub category_id: String,
    pub hidden_media_ids: Vec<u32>,
}

impl From<HiddenSnapshotEntry> for CategoryHiddenEntry {
    fn from(entry: HiddenSnapshotEntry) -> Self {
        Self {
            category_id: entry.category_id.as_str().to_owned(),
            hidden_media_ids: entry.hidden_media_ids.into_iter().map(MediaId::get).collect(),
        }
    }
}

impl TryFrom<CategoryHiddenEntry> for HiddenSnapshotEntry {
    type Error = FacadeError;

    fn try_from(entry: CategoryHiddenEntry) -> Result<Self, Self::Error> {
        Ok(Self {
            category_id: parse_category_id(entry.category_id)?,
            hidden_media_ids: entry
                .hidden_media_ids
                .into_iter()
                .map(parse_media_id)
                .collect::<Result<_, _>>()?,
        })
    }
}

pub(crate) fn parse_category_id(text: String) -> Result<CategoryId, FacadeError> {
    CategoryId::try_from(text).map_err(|_| invalid_argument("a category id is empty"))
}

fn parse_category_name(text: &str) -> Result<CategoryName, FacadeError> {
    CategoryName::new(text).ok_or_else(|| invalid_argument("a category name is empty"))
}

pub(crate) fn parse_media_id(number: u32) -> Result<MediaId, FacadeError> {
    MediaId::new(number).ok_or_else(|| invalid_argument("a media id is zero"))
}

pub(crate) fn find_category(
    connection: &mut Connection,
    category_id: &CategoryId,
) -> Result<CategoryRecord, FacadeError> {
    Ok(categories::read_category_list(connection)?
        .into_iter()
        .find(|record| record.category_id == *category_id)
        .ok_or(CategoryStoreError::UnknownCategory)?)
}

#[uniffi::export]
impl KanshiCore {
    /// # Errors
    /// The store fails.
    pub fn read_category_list(&self) -> Result<Vec<CategoryListItem>, FacadeError> {
        let records = categories::read_category_list(&mut self.locked_connection())?;
        Ok(records.into_iter().map(CategoryListItem::from).collect())
    }

    /// Adds the category only when there is none yet, and returns the list.
    ///
    /// # Errors
    /// An empty id or name, or the store fails.
    pub fn ensure_category_list(
        &self,
        category_id: String,
        name: String,
    ) -> Result<Vec<CategoryListItem>, FacadeError> {
        let category_id = parse_category_id(category_id)?;
        let name = parse_category_name(&name)?;
        let records = categories::ensure_category_list(&mut self.locked_connection(), &category_id, &name)?;
        Ok(records.into_iter().map(CategoryListItem::from).collect())
    }

    /// # Errors
    /// An empty id or name, a taken id, or the store fails.
    pub fn add_category(&self, category_id: String, name: String) -> Result<(), FacadeError> {
        let category_id = parse_category_id(category_id)?;
        let name = parse_category_name(&name)?;
        let empty_fields = CategoryCopiedFields::default();
        Ok(categories::add_category(
            &mut self.locked_connection(),
            &category_id,
            &name,
            &empty_fields,
        )?)
    }

    /// Adds a category that starts with the hidden media, mode, filters and sort of the source.
    ///
    /// # Errors
    /// An empty id or name, an unknown source, a taken id, or the store fails.
    pub fn copy_category(
        &self,
        source_category_id: String,
        category_id: String,
        name: String,
    ) -> Result<(), FacadeError> {
        let source_category_id = parse_category_id(source_category_id)?;
        let category_id = parse_category_id(category_id)?;
        let name = parse_category_name(&name)?;
        // One guard for the read and the write, so no other call changes the source in between.
        let mut connection = self.locked_connection();
        let source = find_category(&mut connection, &source_category_id)?;
        let copied_fields = CategoryCopiedFields {
            hidden_media_ids: source.hidden_media_ids,
            hidden_media_mode: source.hidden_media_mode,
            media_filters: source.media_filters,
            sort_choice: source.sort_choice,
        };
        Ok(categories::add_category(
            &mut connection,
            &category_id,
            &name,
            &copied_fields,
        )?)
    }

    /// # Errors
    /// An empty id or name, an unknown category, or the store fails.
    pub fn rename_category(&self, category_id: String, new_name: String) -> Result<(), FacadeError> {
        let new_name = parse_category_name(&new_name)?;
        let category_id = parse_category_id(category_id)?;
        Ok(categories::rename_category(
            &mut self.locked_connection(),
            &category_id,
            &new_name,
        )?)
    }

    /// # Errors
    /// An empty id, an unknown or the last category, or the store fails.
    pub fn delete_category(&self, category_id: String) -> Result<(), FacadeError> {
        let category_id = parse_category_id(category_id)?;
        Ok(categories::delete_category(
            &mut self.locked_connection(),
            &category_id,
        )?)
    }

    /// # Errors
    /// An empty id, ids that are not exactly the stored ones, or the store fails.
    pub fn reorder_categories(&self, ordered_category_ids: Vec<String>) -> Result<(), FacadeError> {
        let category_ids = ordered_category_ids
            .into_iter()
            .map(parse_category_id)
            .collect::<Result<Vec<_>, _>>()?;
        Ok(categories::reorder_categories(
            &mut self.locked_connection(),
            &category_ids,
        )?)
    }

    /// # Errors
    /// An empty id, an unknown category, or the store fails.
    pub fn set_category_hidden_media_mode(
        &self,
        category_id: String,
        chosen_mode: CategoryHiddenMode,
    ) -> Result<(), FacadeError> {
        let category_id = parse_category_id(category_id)?;
        Ok(categories::set_category_hidden_media_mode(
            &mut self.locked_connection(),
            &category_id,
            chosen_mode.into(),
        )?)
    }

    /// # Errors
    /// An empty id, a zero media id, an unknown category, or the store fails.
    pub fn hide_media_in_category(&self, category_id: String, media_id: u32) -> Result<(), FacadeError> {
        let media_id = parse_media_id(media_id)?;
        let category_id = parse_category_id(category_id)?;
        Ok(categories::hide_media_in_category(
            &mut self.locked_connection(),
            &category_id,
            media_id,
        )?)
    }

    /// # Errors
    /// An empty id, a zero media id, an unknown category, or the store fails.
    pub fn show_media_in_category(&self, category_id: String, media_id: u32) -> Result<(), FacadeError> {
        let media_id = parse_media_id(media_id)?;
        let category_id = parse_category_id(category_id)?;
        Ok(categories::show_media_in_category(
            &mut self.locked_connection(),
            &category_id,
            media_id,
        )?)
    }

    /// # Errors
    /// An empty id, an unknown category, or the store fails.
    pub fn unhide_all_in_category(&self, category_id: String) -> Result<Vec<CategoryHiddenEntry>, FacadeError> {
        let category_id = parse_category_id(category_id)?;
        let snapshot = categories::unhide_all_in_category(&mut self.locked_connection(), &category_id)?;
        Ok(snapshot.into_iter().map(CategoryHiddenEntry::from).collect())
    }

    /// # Errors
    /// The store fails.
    pub fn unhide_everything(&self) -> Result<Vec<CategoryHiddenEntry>, FacadeError> {
        let snapshot = categories::unhide_everything(&mut self.locked_connection())?;
        Ok(snapshot.into_iter().map(CategoryHiddenEntry::from).collect())
    }

    /// # Errors
    /// An empty id, a zero media id, or the store fails.
    pub fn restore_hidden_snapshot(&self, snapshot: Vec<CategoryHiddenEntry>) -> Result<(), FacadeError> {
        let entries = snapshot
            .into_iter()
            .map(HiddenSnapshotEntry::try_from)
            .collect::<Result<Vec<_>, _>>()?;
        Ok(categories::restore_hidden_snapshot(
            &mut self.locked_connection(),
            &entries,
        )?)
    }
}
