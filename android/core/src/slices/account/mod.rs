//! The signed-in `AniList` account (D34). The platform seals the token before it is stored, so no plain
//! token reaches the database.
mod access_token;
mod account_store;
mod reauthentication_state;
mod sign_in;

#[cfg(test)]
mod account_tests;

pub use access_token::{ReceivedToken, is_sign_in_pending, is_token_expired, read_redirect_token};
pub use account_store::{
    AccountSession, create_account_tables, mark_sign_in_pending, read_account_session, read_pending_sign_in_start,
    sign_out, store_session_if_pending,
};
pub use reauthentication_state::ReauthenticationState;
pub use sign_in::{SignInCompletion, SignInError, SignInOutcome, viewer_query};
