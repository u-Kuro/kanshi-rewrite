//! The words for the bins between the cuts of a numeric column, as `number_range_labels.ts`.
const RANGE_BOUNDS_SEPARATOR: &str = " - ";
const RANGE_UNDER: &str = "Under";
const RANGE_OR_MORE: &str = "or more";
const RANGE_ANY_VALUE: &str = "Any value";
pub const RANGE_LABEL_MAX_DECIMAL_PLACES: u8 = 4;

/// Writes the number as the web `toFixed` does: an exact half rounds away from zero, not to even.
pub(super) fn fixed_text(value: f64, decimal_places: u8) -> String {
    let halves = value * f64::from(2_u32 << decimal_places);
    let is_exact_half = halves.fract().abs() <= 0.0 && (halves % 2.0).abs() >= 1.0;
    let rounded_from = match (is_exact_half, value < 0.0) {
        (false, _) => value,
        (true, false) => value.next_up(),
        (true, true) => value.next_down(),
    };
    format!("{rounded_from:.*}", usize::from(decimal_places))
}

fn every_text_differs(texts: &[String]) -> bool {
    texts
        .iter()
        .enumerate()
        .all(|(index, text)| !texts[..index].contains(text))
}

/// The cuts with the fewest decimals, from the starting ones up to the maximum, that tell them all apart.
fn distinct_boundary_texts(cuts: &[f64], starting_decimal_places: u8) -> Vec<String> {
    let texts_with = |places| cuts.iter().map(|&cut| fixed_text(cut, places)).collect::<Vec<_>>();
    (starting_decimal_places..RANGE_LABEL_MAX_DECIMAL_PLACES)
        .map(texts_with)
        .find(|texts| every_text_differs(texts))
        .unwrap_or_else(|| texts_with(RANGE_LABEL_MAX_DECIMAL_PLACES))
}

/// One label per bin, so one more than there are cuts.
#[must_use]
pub fn number_range_labels(cuts: &[f64], starting_decimal_places: u8) -> Vec<String> {
    let texts = distinct_boundary_texts(cuts, starting_decimal_places);
    let (Some(first), Some(last)) = (texts.first(), texts.last()) else {
        return vec![RANGE_ANY_VALUE.to_owned()];
    };
    let middle = texts.windows(2).map(|pair| pair.join(RANGE_BOUNDS_SEPARATOR));
    std::iter::once(format!("{RANGE_UNDER} {first}"))
        .chain(middle)
        .chain([format!("{last} {RANGE_OR_MORE}")])
        .collect()
}
