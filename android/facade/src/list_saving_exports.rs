//! Saves list edits to `AniList` and checks a little later that it kept them. The platform runs the timer.
use std::collections::BTreeMap;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use kanshi_core::kernel::anilist_request::{QueryDocument, RequestPipeline};
use kanshi_core::kernel::contracts::NonEmptyText;
use kanshi_core::kernel::storage::run_write_transaction;
use kanshi_core::slices::account::{AccountSession, read_account_session};
use kanshi_core::slices::list_editing::{
    EditConfirmation, EditedField, SaveListEntryResult, read_list_entry_draft, save_list_entry,
    save_list_entry_mutation,
};
use kanshi_core::slices::user_list::{
    FetchedUserList, UserListChanges, UserListEntry, UserListRefreshError, UserListRequest, apply_user_list_changes_in,
    read_user_list, refresh_user_list, user_list_query,
};

use crate::account_exports::is_session_expired;
use crate::category_exports::parse_media_id;
use crate::core_facade::KanshiCore;
use crate::facade_error::{FacadeError, malformed_document};
use crate::list_editing_exports::{ListDraftItem, read_stored_entry};
use crate::platform_seams::{PlatformClock, PlatformTokenVault, PlatformTransport, request_pipeline};

/// Edits saved within this time of each other are compared in one refetch.
const EDIT_CHECK_DELAY_MILLISECONDS: u64 = 4_000;

#[derive(Debug, Clone, PartialEq, Eq, uniffi::Enum)]
pub enum ListSaveOutcome {
    /// Call `check_saved_edits` this long after the last save.
    Saved {
        check_after_milliseconds: u64,
    },
    NothingToSave,
    SignInRequired,
    Rejected {
        messages: Vec<String>,
    },
    NotSaved,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum EditedFieldKind {
    ListStatus,
    Score,
    Progress,
    ProgressVolumes,
}

impl From<EditedField> for EditedFieldKind {
    fn from(field: EditedField) -> Self {
        match field {
            EditedField::ListStatus => Self::ListStatus,
            EditedField::Score => Self::Score,
            EditedField::Progress => Self::Progress,
            EditedField::ProgressVolumes => Self::ProgressVolumes,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, uniffi::Record)]
pub struct ListEditMismatch {
    pub media_id: u32,
    pub fields: Vec<EditedFieldKind>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum ListRefreshOutcome {
    /// `is_sign_in_required`: only the public list could be read.
    Refreshed {
        entry_count: u64,
        is_sign_in_required: bool,
        is_list_changed: bool,
    },
    /// The check of saved edits reads the list again shortly.
    EditsPending,
    SignedOut,
    NotRefreshed,
}

/// The edits not compared yet, and whose list they belong to.
#[derive(Default)]
struct UncheckedEdits {
    user_name: Option<NonEmptyText>,
    confirmation: EditConfirmation,
}

struct SignedIn {
    user_name: NonEmptyText,
    access_token: String,
}

/// One per app, so edits close together are checked once.
#[derive(uniffi::Object)]
pub struct ListSaving {
    core: Arc<KanshiCore>,
    pipeline: RequestPipeline,
    save_document: QueryDocument,
    list_document: QueryDocument,
    clock: Arc<dyn PlatformClock>,
    token_vault: Arc<dyn PlatformTokenVault>,
    unchecked_edits: Mutex<UncheckedEdits>,
    /// Checks run one after another, so an older list never lands on top of a newer one.
    check_turn: Mutex<()>,
}

fn lock_ignoring_poison<Value>(mutex: &Mutex<Value>) -> MutexGuard<'_, Value> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

impl ListSaving {
    /// `None` when nobody is signed in, the token ran out or the platform cannot open it.
    fn read_signed_in(&self) -> Result<Option<SignedIn>, FacadeError> {
        let session = read_account_session(&self.core.locked_connection())?;
        Ok(session.and_then(|session| {
            let access_token = self.open_unexpired_token(&session)?;
            Some(SignedIn {
                user_name: session.user_name,
                access_token,
            })
        }))
    }

    /// `None` when the token ran out or the platform cannot open it.
    fn open_unexpired_token(&self, session: &AccountSession) -> Option<String> {
        if is_session_expired(session, self.clock.now_milliseconds()) {
            return None;
        }
        let sealed_access_token = session.sealed_access_token.as_str().to_owned();
        self.token_vault.open_token(sealed_access_token).ok()
    }

    /// Without a token only a public list can be read.
    fn refetch_list(
        &self,
        user_name: &NonEmptyText,
        access_token: Option<&str>,
    ) -> Result<FetchedUserList, UserListRefreshError> {
        refresh_user_list(
            &UserListRequest {
                pipeline: &self.pipeline,
                document: &self.list_document,
                username: user_name,
                entries_per_chunk: u32::MAX,
                access_token,
            },
            || self.core.locked_connection(),
        )
    }

    /// Nothing is written unless the stored list is this user's.
    fn store_entries(&self, user_name: &NonEmptyText, entries: &[UserListEntry]) -> rusqlite::Result<()> {
        run_write_transaction(&mut self.core.locked_connection(), |transaction| {
            apply_user_list_changes_in(
                transaction,
                &UserListChanges {
                    expected_username: Some(user_name.as_str()),
                    entries,
                    removed_media_ids: &[],
                },
            )
        })?;
        Ok(())
    }
}

#[uniffi::export]
impl ListSaving {
    /// # Errors
    /// Only for a malformed committed query.
    #[uniffi::constructor]
    pub fn new(
        core: Arc<KanshiCore>,
        transport: Arc<dyn PlatformTransport>,
        clock: Arc<dyn PlatformClock>,
        token_vault: Arc<dyn PlatformTokenVault>,
    ) -> Result<Arc<Self>, FacadeError> {
        Ok(Arc::new(Self {
            core,
            pipeline: request_pipeline(transport, Arc::clone(&clock)),
            save_document: save_list_entry_mutation().map_err(malformed_document)?,
            list_document: user_list_query().map_err(malformed_document)?,
            clock,
            token_vault,
            unchecked_edits: Mutex::default(),
            check_turn: Mutex::default(),
        }))
    }

    /// Sends only the changed fields and stores the answer. Blocks until `AniList` answers.
    ///
    /// # Errors
    /// The media id is zero or the store fails.
    pub fn save_list_draft(&self, media_id: u32, draft: ListDraftItem) -> Result<ListSaveOutcome, FacadeError> {
        let media_id = parse_media_id(media_id)?;
        let stored_entry = read_stored_entry(&mut self.core.locked_connection(), media_id)?;
        let Some(change) = read_list_entry_draft(media_id, stored_entry.as_ref(), &draft.into()).change else {
            return Ok(ListSaveOutcome::NothingToSave);
        };
        let Some(signed_in) = self.read_signed_in()? else {
            return Ok(ListSaveOutcome::SignInRequired);
        };
        let saved_entry = match save_list_entry(&self.pipeline, &self.save_document, &signed_in.access_token, &change) {
            SaveListEntryResult::Saved(saved_entry) => saved_entry,
            SaveListEntryResult::SignInRequired => return Ok(ListSaveOutcome::SignInRequired),
            SaveListEntryResult::Rejected(messages) => return Ok(ListSaveOutcome::Rejected { messages }),
            SaveListEntryResult::NotSaved => return Ok(ListSaveOutcome::NotSaved),
        };
        // Held while storing, so a running check cannot put an older answer over this one.
        let mut unchecked_edits = lock_ignoring_poison(&self.unchecked_edits);
        if unchecked_edits.user_name.as_ref() != Some(&signed_in.user_name) {
            *unchecked_edits = UncheckedEdits {
                user_name: Some(signed_in.user_name.clone()),
                confirmation: EditConfirmation::default(),
            };
        }
        unchecked_edits.confirmation.add_saved_edit(&change, saved_entry);
        self.store_entries(&signed_in.user_name, &[saved_entry])?;
        Ok(ListSaveOutcome::Saved {
            check_after_milliseconds: EDIT_CHECK_DELAY_MILLISECONDS,
        })
    }

    /// Reads the signed-in user's whole list again. Blocks until `AniList` answers.
    ///
    /// # Errors
    /// The store fails.
    pub fn refresh_stored_list(&self) -> Result<ListRefreshOutcome, FacadeError> {
        let _turn = lock_ignoring_poison(&self.check_turn);
        if lock_ignoring_poison(&self.unchecked_edits)
            .confirmation
            .has_unchecked_edits()
        {
            return Ok(ListRefreshOutcome::EditsPending);
        }
        let Some(session) = read_account_session(&self.core.locked_connection())? else {
            return Ok(ListRefreshOutcome::SignedOut);
        };
        let access_token = self.open_unexpired_token(&session);
        let stored_before = read_user_list(&mut self.core.locked_connection())?;
        let fetched = match self.refetch_list(&session.user_name, access_token.as_deref()) {
            Ok(fetched_list) => fetched_list,
            Err(UserListRefreshError::Fetch(_)) => return Ok(ListRefreshOutcome::NotRefreshed),
            Err(UserListRefreshError::Store(error)) => return Err(error.into()),
        };
        // An edit saved during the fetch is newer than what was just written.
        let saved_meanwhile = lock_ignoring_poison(&self.unchecked_edits)
            .confirmation
            .finish_check(BTreeMap::new(), None)
            .entries_to_store_again;
        self.store_entries(&session.user_name, &saved_meanwhile)?;
        let is_list_changed = read_user_list(&mut self.core.locked_connection())?.entries != stored_before.entries;
        Ok(ListRefreshOutcome::Refreshed {
            entry_count: fetched.entries.len() as u64,
            is_sign_in_required: access_token.is_none() || fetched.is_token_refused,
            is_list_changed,
        })
    }

    /// Refetches the list and reports the edits `AniList` did not keep. Empty when all were kept, when
    /// there was nothing to check and when the list could not be fetched.
    ///
    /// # Errors
    /// The store fails.
    pub fn check_saved_edits(&self) -> Result<Vec<ListEditMismatch>, FacadeError> {
        let _turn = lock_ignoring_poison(&self.check_turn);
        let (user_name, checked_edits) = {
            let mut unchecked_edits = lock_ignoring_poison(&self.unchecked_edits);
            (
                unchecked_edits.user_name.clone(),
                unchecked_edits.confirmation.begin_check(),
            )
        };
        if checked_edits.is_empty() {
            return Ok(Vec::new());
        }
        // After a sign out or with another account, the edits no longer belong to the stored list.
        let Some(signed_in) = self
            .read_signed_in()?
            .filter(|signed_in| user_name.as_ref() == Some(&signed_in.user_name))
        else {
            return Ok(Vec::new());
        };
        let fetched = self.refetch_list(&signed_in.user_name, Some(&signed_in.access_token));
        let fetched_entries = match &fetched {
            Ok(fetched_list) => Some(fetched_list.entries.as_slice()),
            Err(UserListRefreshError::Fetch(_)) => None,
            Err(UserListRefreshError::Store(error)) => {
                return Err(FacadeError::Store {
                    detail: error.to_string(),
                });
            }
        };
        let mut unchecked_edits = lock_ignoring_poison(&self.unchecked_edits);
        if unchecked_edits.user_name != user_name {
            return Ok(Vec::new());
        }
        let checked = unchecked_edits
            .confirmation
            .finish_check(checked_edits, fetched_entries);
        self.store_entries(&signed_in.user_name, &checked.entries_to_store_again)?;
        Ok(checked
            .differences
            .into_iter()
            .map(|difference| ListEditMismatch {
                media_id: difference.media_id.get(),
                fields: difference.field_names.into_iter().map(EditedFieldKind::from).collect(),
            })
            .collect())
    }
}
