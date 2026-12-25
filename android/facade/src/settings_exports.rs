//! The settings screen's read and write.
use kanshi_core::slices::settings::{ColorScheme, SettingEntry, read_setting_entries, replace_setting_entries};

use crate::core_facade::KanshiCore;
use crate::facade_error::FacadeError;

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum ColorSchemeChoice {
    System,
    Light,
    Dark,
}

impl From<ColorScheme> for ColorSchemeChoice {
    fn from(scheme: ColorScheme) -> Self {
        match scheme {
            ColorScheme::System => Self::System,
            ColorScheme::Light => Self::Light,
            ColorScheme::Dark => Self::Dark,
        }
    }
}

impl From<ColorSchemeChoice> for ColorScheme {
    fn from(choice: ColorSchemeChoice) -> Self {
        match choice {
            ColorSchemeChoice::System => Self::System,
            ColorSchemeChoice::Light => Self::Light,
            ColorSchemeChoice::Dark => Self::Dark,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Record)]
pub struct AppSettings {
    pub color_scheme: ColorSchemeChoice,
    pub auto_update: bool,
    pub auto_export: bool,
}

/// The values before the person changes anything, as the web's settings entries have them.
const DEFAULT_SETTINGS: AppSettings = AppSettings {
    color_scheme: ColorSchemeChoice::System,
    auto_update: true,
    auto_export: false,
};

#[uniffi::export]
impl KanshiCore {
    /// # Errors
    /// The store fails, or a stored entry is corrupt.
    pub fn read_app_settings(&self) -> Result<AppSettings, FacadeError> {
        let entries = read_setting_entries(&self.locked_connection())?;
        Ok(entries.into_iter().fold(DEFAULT_SETTINGS, |mut settings, entry| {
            match entry {
                SettingEntry::ColorScheme(scheme) => settings.color_scheme = scheme.into(),
                SettingEntry::AutoUpdate(is_enabled) => settings.auto_update = is_enabled,
                SettingEntry::AutoExport(is_enabled) => settings.auto_export = is_enabled,
            }
            settings
        }))
    }

    /// All of them in one transaction.
    ///
    /// # Errors
    /// The store fails; the stored settings are then unchanged.
    pub fn save_app_settings(&self, settings: AppSettings) -> Result<(), FacadeError> {
        let mut connection = self.locked_connection();
        let transaction = connection.transaction()?;
        replace_setting_entries(
            &transaction,
            &[
                SettingEntry::ColorScheme(settings.color_scheme.into()),
                SettingEntry::AutoUpdate(settings.auto_update),
                SettingEntry::AutoExport(settings.auto_export),
            ],
        )?;
        transaction.commit()?;
        Ok(())
    }
}
