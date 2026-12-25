use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};

use crate::platform_seams::{PlatformClock, PlatformClockError, PlatformTokenError, PlatformTokenVault};

pub(crate) const NOW_MILLISECONDS: u64 = 1_000_000;
pub(crate) const ACCESS_TOKEN: &str = "opened-token";

pub(crate) struct ScratchDirectory(PathBuf);

impl ScratchDirectory {
    pub(crate) fn new(label: &str) -> Self {
        let path = std::env::temp_dir().join(format!("kanshi-facade-{label}-{}", std::process::id()));
        fs::create_dir_all(&path).unwrap();
        Self(path)
    }

    pub(crate) fn file(&self, name: &str) -> String {
        self.0.join(name).to_str().unwrap().to_owned()
    }
}

impl Drop for ScratchDirectory {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

/// Time passes only while something sleeps, so the rate limiter's waits end at once.
#[derive(Default)]
pub(crate) struct SleepingClock {
    slept_milliseconds: AtomicU64,
}

impl PlatformClock for SleepingClock {
    fn now_milliseconds(&self) -> u64 {
        NOW_MILLISECONDS + self.slept_milliseconds.load(Ordering::SeqCst)
    }

    fn sleep_milliseconds(&self, duration_milliseconds: u64) -> Result<(), PlatformClockError> {
        self.slept_milliseconds
            .fetch_add(duration_milliseconds, Ordering::SeqCst);
        Ok(())
    }
}

pub(crate) struct FixedVault;

impl PlatformTokenVault for FixedVault {
    fn open_token(&self, _sealed_access_token: String) -> Result<String, PlatformTokenError> {
        Ok(ACCESS_TOKEN.to_owned())
    }

    fn seal_token(&self, access_token: String) -> Result<String, PlatformTokenError> {
        Ok(access_token)
    }
}
