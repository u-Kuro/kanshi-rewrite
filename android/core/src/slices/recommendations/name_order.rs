//! The order of names as people read them.
use std::cmp::Ordering;

/// Runs of digits compare as numbers, so "2-3" comes before "10-12". Letter case only breaks ties.
pub(super) fn compare_with_numbers(left: &str, right: &str) -> Ordering {
    name_parts(left).cmp(&name_parts(right)).then_with(|| left.cmp(right))
}

/// A digit run without its leading zeros is ordered by length and then by digits; any other character stands alone.
fn name_parts(name: &str) -> Vec<(usize, String)> {
    let mut parts: Vec<(usize, String)> = Vec::new();
    let mut digits = String::new();
    for character in name.chars() {
        if character.is_ascii_digit() {
            digits.push(character);
            continue;
        }
        push_number_part(&mut parts, &mut digits);
        parts.push((usize::MAX, character.to_lowercase().collect()));
    }
    push_number_part(&mut parts, &mut digits);
    parts
}

fn push_number_part(parts: &mut Vec<(usize, String)>, digits: &mut String) {
    if !digits.is_empty() {
        let number = digits.trim_start_matches('0');
        parts.push((number.len(), number.to_owned()));
        digits.clear();
    }
}
