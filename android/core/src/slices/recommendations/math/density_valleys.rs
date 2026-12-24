//! The low points between the peaks of a density curve, as `density_valleys.ts`.

fn flat_run_end(curve_values: &[f64], first_index: usize) -> usize {
    let bottom_value = curve_values[first_index];
    let mut run_end = first_index + 1;
    while run_end + 1 < curve_values.len() && curve_values[run_end].total_cmp(&bottom_value).is_eq() {
        run_end += 1;
    }
    run_end
}

/// A flat bottom counts once, at its (lower) middle.
#[must_use]
pub fn density_valleys(curve_values: &[f64]) -> Vec<usize> {
    let mut valley_indices = Vec::new();
    for index in 1..curve_values.len().saturating_sub(1) {
        let current_value = curve_values[index];
        if current_value < curve_values[index - 1] {
            let run_end = flat_run_end(curve_values, index);
            if curve_values[run_end] > current_value {
                valley_indices.push(usize::midpoint(index, run_end - 1));
            }
        }
    }
    valley_indices
}
