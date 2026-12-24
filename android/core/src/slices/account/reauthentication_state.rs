use std::sync::atomic::{AtomicBool, Ordering};

/// Raised once, however many requests fail; signed-in calls stop while it is required.
#[derive(Debug, Default)]
pub struct ReauthenticationState {
    is_required: AtomicBool,
}

impl ReauthenticationState {
    /// Call when a token is expired or a signed-in request fails authentication. True only for the call
    /// that raised it, which shows the one notice.
    pub fn require(&self) -> bool {
        !self.is_required.swap(true, Ordering::SeqCst)
    }

    #[must_use]
    pub fn is_required(&self) -> bool {
        self.is_required.load(Ordering::SeqCst)
    }

    /// Call after a successful sign-in or a sign out.
    pub fn clear(&self) {
        self.is_required.store(false, Ordering::SeqCst);
    }
}
