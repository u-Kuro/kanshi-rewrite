use super::work_observer::WorkObserver;

/// Keeps every progress report and asks to stop once it has had as many as `cancel_after`.
#[derive(Default)]
pub(super) struct RecordingObserver {
    pub(super) reports: Vec<(usize, usize)>,
    pub(super) cancel_after: Option<usize>,
}

impl WorkObserver for RecordingObserver {
    fn is_cancelled(&self) -> bool {
        self.cancel_after.is_some_and(|count| self.reports.len() >= count)
    }

    fn progressed(&mut self, done: usize, total: usize) {
        self.reports.push((done, total));
    }
}
