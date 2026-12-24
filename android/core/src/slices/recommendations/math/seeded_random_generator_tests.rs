//! Reference values printed by numpy 2.5.3, as in `seeded_random_generator.test.ts`.
#![expect(clippy::unreadable_literal, reason = "the values are written as numpy prints them")]
use std::collections::HashSet;

use super::seeded_random_generator::SeededRandomGenerator;

#[test]
fn random_matches_numpy() {
    let cases: [(u64, [f64; 5]); 3] = [
        (
            0,
            [
                0.6369616873214543,
                0.2697867137638703,
                0.04097352393619469,
                0.016527635528529094,
                0.8132702392002724,
            ],
        ),
        (
            1,
            [
                0.5118216247002567,
                0.9504636963259353,
                0.14415961271963373,
                0.9486494471372439,
                0.31183145201048545,
            ],
        ),
        // 2^40 + 7 needs a second 32-bit entropy word.
        (
            1_099_511_627_783,
            [
                0.829812891829413,
                0.25530515834910417,
                0.15379071585298754,
                0.6745045458676086,
                0.7388407191925654,
            ],
        ),
    ];
    for (seed, expected) in cases {
        let mut generator = SeededRandomGenerator::new(seed);
        let drawn = expected.map(|_| generator.random());
        assert_eq!(drawn.map(f64::to_bits), expected.map(f64::to_bits), "seed {seed}");
    }
}

/// What numpy drew: the first values, the sum of all of them and the last three.
struct ChoiceCase {
    population_size: u32,
    sample_size: u32,
    first_values: &'static [u32],
    value_sum: u64,
    last_values: [u32; 3],
}

#[test]
fn choice_matches_numpy() {
    let case = |(population_size, sample_size), first_values, value_sum, last_values| ChoiceCase {
        population_size,
        sample_size,
        first_values,
        value_sum,
        last_values,
    };
    let cases = [
        case((10, 3), &[5, 9, 6], 20, [5, 9, 6]),
        case(
            (20000, 15000),
            &[19445, 3758, 873, 14393, 9426, 16932, 9329, 9151, 4049, 11118],
            150_040_222,
            [10221, 12738, 17012],
        ),
        case(
            (20000, 100),
            &[5276, 440, 6754, 14379, 1779, 10491, 669, 15243, 16192, 9591],
            1_020_706,
            [3501, 18660, 8040],
        ),
    ];
    for case in cases {
        let sample = SeededRandomGenerator::new(0).choice(case.population_size, case.sample_size);
        assert_eq!(sample.len(), case.sample_size as usize);
        assert_eq!(&sample[..case.first_values.len()], case.first_values);
        assert_eq!(sample[sample.len() - 3..], case.last_values);
        assert_eq!(
            sample.iter().map(|value| u64::from(*value)).sum::<u64>(),
            case.value_sum
        );
    }
}

#[test]
fn choice_gives_distinct_values_inside_the_population() {
    for (population_size, sample_size) in [(50, 20), (50, 50), (50, 0), (0, 0)] {
        let sample = SeededRandomGenerator::new(1_099_511_627_783).choice(population_size, sample_size);
        assert_eq!(sample.iter().collect::<HashSet<_>>().len(), sample_size as usize);
        assert!(sample.iter().all(|value| *value < population_size));
    }
}
