//! The `UniFFI` facade: the only calls Kotlin makes into the Rust core. No Android API in here.
// The generated scaffolding is unsafe code and takes every argument by value.
#![allow(unsafe_code, clippy::needless_pass_by_value)]

mod account_exports;
mod affinity_exports;
mod backup_exports;
mod category_exports;
mod core_facade;
mod details_exports;
mod diagnostics_exports;
mod facade_error;
mod list_editing_exports;
mod list_saving_exports;
mod media_list_exports;
mod platform_seams;
mod run_exports;
mod settings_exports;
mod sign_in_exports;

pub use account_exports::AccountSummary;
pub use affinity_exports::{AffinityBarItem, AffinityGroupBars, AffinityStanding, AffinityTaste};
pub use backup_exports::BackupFailure;
pub use category_exports::{CategoryHiddenEntry, CategoryHiddenMode, CategoryListItem, CategoryRefusal};
pub use core_facade::{KanshiCore, SkippedRecordCount};
pub use details_exports::{MediaDetailsItem, MediaDetailsTagItem, MediaFormatKind, ReleaseStatusKind, SeasonKind};
pub use diagnostics_exports::{DiagnosticsFileNames, DiagnosticsLevel, add_diagnostics_entry, diagnostics_file_names};
pub use facade_error::FacadeError;
pub use list_editing_exports::{ListDraftCheck, ListDraftItem, ListStatusKind};
pub use list_saving_exports::{EditedFieldKind, ListEditMismatch, ListRefreshOutcome, ListSaveOutcome, ListSaving};
pub use media_list_exports::{CategoryPage, LocalMoment, MediaCardItem, MediaKind};
pub use platform_seams::{
    ClockAdapter, PlatformClock, PlatformClockError, PlatformHttpRequest, PlatformHttpResponse, PlatformResponseHeader,
    PlatformTokenError, PlatformTokenVault, PlatformTransport, PlatformTransportError, TransportAdapter,
};
pub use run_exports::{RunListener, RunOutcome};
pub use settings_exports::{AppSettings, ColorSchemeChoice};
pub use sign_in_exports::{AccountSignIn, SignInResult};

uniffi::setup_scaffolding!();

#[cfg(test)]
mod backup_exports_tests;
#[cfg(test)]
mod category_exports_tests;
#[cfg(test)]
mod core_facade_tests;
#[cfg(test)]
mod details_exports_tests;
#[cfg(test)]
mod diagnostics_exports_tests;
#[cfg(test)]
mod list_saving_exports_tests;
#[cfg(test)]
mod media_list_exports_tests;
#[cfg(test)]
mod platform_seams_tests;
#[cfg(test)]
mod run_exports_tests;
#[cfg(test)]
mod settings_exports_tests;
#[cfg(test)]
mod sign_in_exports_tests;
#[cfg(test)]
mod test_support;
