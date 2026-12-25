//! Who is signed in, and signing out. Signing in belongs to the Android login.
use kanshi_core::slices::account::{AccountSession, is_token_expired, read_account_session, sign_out};

use crate::core_facade::KanshiCore;
use crate::facade_error::FacadeError;

#[derive(Debug, Clone, PartialEq, Eq, uniffi::Record)]
pub struct AccountSummary {
    pub user_name: String,
    /// Signing in again is needed before any signed-in call.
    pub is_expired: bool,
}

pub(crate) fn is_session_expired(session: &AccountSession, now_milliseconds: u64) -> bool {
    let expires_at_milliseconds = session.expires_at_ms.and_then(|expiry| u64::try_from(expiry).ok());
    is_token_expired(expires_at_milliseconds, now_milliseconds)
}

#[uniffi::export]
impl KanshiCore {
    /// `None` when nobody is signed in.
    ///
    /// # Errors
    /// The store fails.
    pub fn read_account_summary(&self, now_milliseconds: u64) -> Result<Option<AccountSummary>, FacadeError> {
        Ok(
            read_account_session(&self.locked_connection())?.map(|session| AccountSummary {
                is_expired: is_session_expired(&session, now_milliseconds),
                user_name: session.user_name.as_str().to_owned(),
            }),
        )
    }

    /// Removes the token and any pending sign-in. Stored list data stays.
    ///
    /// # Errors
    /// The store fails.
    pub fn sign_out_account(&self) -> Result<(), FacadeError> {
        sign_out(&mut self.locked_connection())?;
        Ok(())
    }
}
