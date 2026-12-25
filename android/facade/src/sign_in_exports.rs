//! Signs in to `AniList`: the platform opens the address in a browser and hands the redirect back.
use std::sync::Arc;

use kanshi_core::kernel::anilist_request::{QueryDocument, RequestPipeline};
use kanshi_core::kernel::contracts::NonEmptyText;
use kanshi_core::slices::account::{SignInCompletion, SignInError, SignInOutcome, mark_sign_in_pending, viewer_query};

use crate::core_facade::KanshiCore;
use crate::facade_error::{FacadeError, malformed_document};
use crate::platform_seams::{PlatformClock, PlatformTokenVault, PlatformTransport, request_pipeline};

const AUTHORIZE_URL: &str = "https://anilist.co/api/v2/oauth/authorize";

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum SignInResult {
    SignedIn,
    /// No sign-in was waiting for this redirect.
    Ignored,
    Failed,
}

#[derive(uniffi::Object)]
pub struct AccountSignIn {
    core: Arc<KanshiCore>,
    pipeline: RequestPipeline,
    viewer_document: QueryDocument,
    clock: Arc<dyn PlatformClock>,
    token_vault: Arc<dyn PlatformTokenVault>,
}

impl AccountSignIn {
    fn now_milliseconds(&self) -> i64 {
        i64::try_from(self.clock.now_milliseconds()).unwrap_or(i64::MAX)
    }
}

#[uniffi::export]
impl AccountSignIn {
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
            viewer_document: viewer_query().map_err(malformed_document)?,
            clock,
            token_vault,
        }))
    }

    /// The address to open in the browser. Only a redirect that arrives soon after this call is accepted.
    ///
    /// # Errors
    /// The store fails.
    pub fn begin_sign_in(&self, client_id: String) -> Result<String, FacadeError> {
        mark_sign_in_pending(&self.core.locked_connection(), self.now_milliseconds())?;
        Ok(format!("{AUTHORIZE_URL}?client_id={client_id}&response_type=token"))
    }

    /// `redirect_fragment` is what follows the `#` of the redirect address. Blocks until `AniList` answers.
    ///
    /// # Errors
    /// The store fails.
    pub fn complete_sign_in(&self, redirect_fragment: String) -> Result<SignInResult, FacadeError> {
        let completion = SignInCompletion {
            pipeline: &self.pipeline,
            document: &self.viewer_document,
            now_ms: self.now_milliseconds(),
        };
        let seal_token = |access_token: &str| {
            let sealed_token = self.token_vault.seal_token(access_token.to_owned()).ok()?;
            NonEmptyText::try_from(sealed_token).ok()
        };
        match completion.complete(&redirect_fragment, seal_token, || self.core.locked_connection()) {
            Ok(SignInOutcome::SignedIn) => Ok(SignInResult::SignedIn),
            Ok(SignInOutcome::Ignored) => Ok(SignInResult::Ignored),
            Ok(SignInOutcome::Failed) | Err(SignInError::Sealing) => Ok(SignInResult::Failed),
            Err(SignInError::Store(error)) => Err(error.into()),
        }
    }
}
