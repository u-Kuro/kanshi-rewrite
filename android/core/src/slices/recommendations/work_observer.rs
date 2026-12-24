//! How long work of the recommender reports its progress and is asked to stop.
#[must_use]
pub fn share_of(done: usize, total: usize) -> f64 {
    let as_number = |count: usize| u32::try_from(count).map_or(f64::INFINITY, f64::from);
    as_number(done) / as_number(total)
}

pub trait WorkObserver: Send {
    fn is_cancelled(&self) -> bool;
    fn progressed(&mut self, done: usize, total: usize);
}
