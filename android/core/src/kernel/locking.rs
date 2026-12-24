//! Locks around plain numbers and maps: a panic elsewhere cannot leave them half written, so poison is ignored.
use std::sync::{Mutex, MutexGuard, PoisonError};

pub fn lock_ignoring_poison<Guarded>(mutex: &Mutex<Guarded>) -> MutexGuard<'_, Guarded> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}
