//! Makes every level one unbroken run of positions, as `contiguous_levels.ts`.
use std::collections::BTreeMap;

use super::numeric_array_math::mean_of;

/// An unbroken run of one level.
#[derive(Debug, Clone, Copy)]
struct LevelRun {
    level: u32,
    start: usize,
    end: usize,
    item_total: u64,
}

impl LevelRun {
    /// The longer run is stronger, then the one with more items.
    fn strength(self) -> (usize, u64) {
        (self.end - self.start, self.item_total)
    }
}

fn level_runs_of(counts: &[u32], levels: &[u32]) -> Vec<LevelRun> {
    let mut start = 0;
    levels
        .chunk_by(|left, right| left == right)
        .map(|run_levels| {
            let end = start + run_levels.len();
            let item_total = counts[start..end].iter().map(|&count| u64::from(count)).sum();
            let run = LevelRun {
                level: run_levels[0],
                start,
                end,
                item_total,
            };
            start = end;
            run
        })
        .collect()
}

/// The strongest run of every level (the first one on a tie), in order of position.
fn anchor_runs_of(runs: &[LevelRun]) -> Vec<LevelRun> {
    let mut anchor_of_level = BTreeMap::<u32, LevelRun>::new();
    for &run in runs {
        let anchor = anchor_of_level.entry(run.level).or_insert(run);
        if run.strength() > anchor.strength() {
            *anchor = run;
        }
    }
    let mut anchors: Vec<LevelRun> = anchor_of_level.into_values().collect();
    anchors.sort_by_key(|anchor| anchor.start);
    anchors
}

/// The mean logarithm of the counts of one level.
fn level_centre_of(log_counts: &[f64], levels: &[u32], level: u32) -> f64 {
    let level_logs: Vec<f64> = log_counts
        .iter()
        .zip(levels)
        .filter(|&(_, &other)| other == level)
        .map(|(&log_count, _)| log_count)
        .collect();
    mean_of(&level_logs)
}

fn squared_distance(value: f64, centre: f64) -> f64 {
    let distance = value - centre;
    distance * distance
}

/// How many of the gap's counts join the left level so that both levels stay closest to their centres.
fn best_cut_within(gap_logs: &[f64], left_centre: f64, right_centre: f64) -> usize {
    let all_right_cost: f64 = gap_logs
        .iter()
        .map(|&log_count| squared_distance(log_count, right_centre))
        .sum();
    let (mut left_cost, mut right_cost) = (0.0, 0.0);
    let (mut best_cut, mut best_cost) = (0, all_right_cost);
    for (cut, &log_count) in (1..).zip(gap_logs) {
        left_cost += squared_distance(log_count, left_centre);
        right_cost += squared_distance(log_count, right_centre);
        let cut_cost = left_cost + (all_right_cost - right_cost);
        if cut_cost < best_cost {
            (best_cut, best_cost) = (cut, cut_cost);
        }
    }
    best_cut
}

/// Keeps the anchor run of every level and shares the positions between two anchors among their levels.
#[must_use]
pub fn make_levels_contiguous(counts: &[u32], levels: Vec<u32>) -> Vec<u32> {
    let runs = level_runs_of(counts, &levels);
    let anchors = anchor_runs_of(&runs);
    if runs.len() == anchors.len() {
        return levels;
    }
    let log_counts: Vec<f64> = counts.iter().map(|&count| f64::from(count).ln()).collect();
    let mut result = vec![0; levels.len()];
    result[..anchors[0].start].fill(anchors[0].level);
    for anchor in &anchors {
        result[anchor.start..anchor.end].fill(anchor.level);
    }
    for pair in anchors.windows(2) {
        let (left, right) = (pair[0], pair[1]);
        let cut = left.end
            + best_cut_within(
                &log_counts[left.end..right.start],
                level_centre_of(&log_counts, &levels, left.level),
                level_centre_of(&log_counts, &levels, right.level),
            );
        result[left.end..cut].fill(left.level);
        result[cut..right.start].fill(right.level);
    }
    let last = anchors[anchors.len() - 1];
    result[last.end..].fill(last.level);
    result
}
