//! The frequency classes of distinct counts, by the Jenks programme on their logarithms, as `jenks_count_levels.ts`.

const JENKS_NOISE_FACTOR: f64 = 1.5;
const JENKS_FIT_TOLERANCE: f64 = 1e-12;

/// The weighted sums of the logarithms of a run of counts.
#[derive(Debug, Clone, Copy, Default)]
struct LogMoments {
    weight: f64,
    log_sum: f64,
    log_square_sum: f64,
}

impl LogMoments {
    fn add(&mut self, weight: f64, log_count: f64) {
        self.weight += weight;
        self.log_sum += weight * log_count;
        self.log_square_sum += weight * log_count * log_count;
    }

    /// The moments from `range_start` up to but not including `range_end`.
    fn between(prefixes: &[Self], range_start: usize, range_end: usize) -> Self {
        let (before, through) = (prefixes[range_start], prefixes[range_end]);
        Self {
            weight: through.weight - before.weight,
            log_sum: through.log_sum - before.log_sum,
            log_square_sum: through.log_square_sum - before.log_square_sum,
        }
    }

    fn squared_error(self) -> f64 {
        self.log_square_sum - (self.log_sum * self.log_sum) / self.weight
    }
}

fn prefix_moments_of(weighted_logs: impl Iterator<Item = (f64, f64)>) -> Vec<LogMoments> {
    let mut total = LogMoments::default();
    let following = weighted_logs.map(|(weight, log_count)| {
        total.add(weight, log_count);
        total
    });
    std::iter::once(LogMoments::default()).chain(following).collect()
}

/// Every distinct count weighs once per value that has it, or once per item of those values.
struct CountPrefixes {
    by_value: Vec<LogMoments>,
    by_item: Vec<LogMoments>,
}

impl CountPrefixes {
    fn new(distinct_counts: &[u32], count_weights: &[u32]) -> Self {
        let entries = || distinct_counts.iter().zip(count_weights);
        Self {
            by_value: prefix_moments_of(entries().map(|(&count, &weight)| (f64::from(weight), f64::from(count).ln()))),
            by_item: prefix_moments_of(
                entries().map(|(&count, &weight)| (f64::from(weight) * f64::from(count), f64::from(count).ln())),
            ),
        }
    }

    fn squared_error_of(&self, range_start: usize, range_end: usize) -> f64 {
        LogMoments::between(&self.by_value, range_start, range_end).squared_error()
    }

    fn is_noise_only(&self, range_start: usize, range_end: usize) -> bool {
        let variance_sum = LogMoments::between(&self.by_item, range_start, range_end).squared_error();
        let value_weight = LogMoments::between(&self.by_value, range_start, range_end).weight;
        variance_sum.max(0.0) <= JENKS_NOISE_FACTOR * (value_weight - 1.0).max(1.0)
    }

    fn all_classes_noise(&self, class_starts: &[usize], entry_total: usize) -> bool {
        let class_ends = class_starts.iter().skip(1).copied().chain([entry_total]);
        class_starts
            .iter()
            .zip(class_ends)
            .all(|(&class_start, class_end)| self.is_noise_only(class_start, class_end))
    }

    /// The best cost of every prefix split into `class_count` classes, and where its last class starts.
    fn next_layer_of(&self, previous_costs: &[f64], class_count: usize) -> (Vec<f64>, Vec<usize>) {
        let mut costs = vec![f64::INFINITY; previous_costs.len()];
        let mut back_pointers = vec![0; previous_costs.len()];
        for range_end in class_count..previous_costs.len() {
            let first_start = class_count - 1;
            let (best_start, best_cost) = (first_start..range_end)
                .map(|start| {
                    (
                        start,
                        previous_costs[start] + self.squared_error_of(start, range_end).max(0.0),
                    )
                })
                .fold((first_start, f64::INFINITY), |best, candidate| {
                    if candidate.1 < best.1 { candidate } else { best }
                });
            costs[range_end] = best_cost;
            back_pointers[range_end] = best_start;
        }
        (costs, back_pointers)
    }
}

fn class_starts_from(back_pointer_layers: &[Vec<usize>], entry_total: usize) -> Vec<usize> {
    let mut range_end = entry_total;
    let mut class_starts: Vec<usize> = back_pointer_layers
        .iter()
        .rev()
        .map(|back_pointers| {
            range_end = back_pointers[range_end];
            range_end
        })
        .collect();
    class_starts.push(0);
    class_starts.reverse();
    class_starts
}

/// The class of every distinct count, adding classes until the fit reaches `target` or only noise is left.
#[must_use]
pub fn jenks_count_levels(distinct_counts: &[u32], count_weights: &[u32], target: f64) -> Vec<u32> {
    let entry_total = distinct_counts.len();
    let prefixes = CountPrefixes::new(distinct_counts, count_weights);
    let mut costs: Vec<f64> = std::iter::once(0.0)
        .chain((1..=entry_total).map(|range_end| prefixes.squared_error_of(0, range_end)))
        .collect();
    let total_cost = costs[entry_total];
    let mut back_pointer_layers = Vec::new();
    let mut class_starts = vec![0];
    while costs[entry_total] > (1.0 - target) * total_cost + JENKS_FIT_TOLERANCE
        && !prefixes.all_classes_noise(&class_starts, entry_total)
        && class_starts.len() < entry_total
    {
        let (next_costs, back_pointers) = prefixes.next_layer_of(&costs, class_starts.len() + 1);
        costs = next_costs;
        back_pointer_layers.push(back_pointers);
        class_starts = class_starts_from(&back_pointer_layers, entry_total);
    }
    let mut levels = vec![0; entry_total];
    for (level, &class_start) in (0..).zip(&class_starts).skip(1) {
        levels[class_start..].fill(level);
    }
    levels
}
