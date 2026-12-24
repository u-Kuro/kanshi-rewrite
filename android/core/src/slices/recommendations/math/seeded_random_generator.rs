//! numpy's `default_rng(seed)` (`SeedSequence` plus PCG64), so a seed gives the same `random()` and
//! `choice(.., replace=False)` values as numpy and the web (`seeded_random_generator.ts`).
use std::collections::HashSet;

const ENTROPY_POOL_SIZE: usize = 4;
const SEED_WORD_COUNT: usize = 8;
const WORD_BITS: u32 = 32;
const UINT64_BITS: u32 = 64;
const XOR_SHIFT_BITS: u32 = 16;
const POOL_HASH_INITIAL_CONSTANT: u32 = 0x43b0_d7e5;
const POOL_HASH_CONSTANT_MULTIPLIER: u32 = 0x931e_8875;
const POOL_MIX_LEFT_MULTIPLIER: u32 = 0xca01_f9dd;
const POOL_MIX_RIGHT_MULTIPLIER: u32 = 0x4973_f715;
const OUTPUT_HASH_INITIAL_CONSTANT: u32 = 0x8b51_f9dd;
const OUTPUT_HASH_CONSTANT_MULTIPLIER: u32 = 0x58f3_8ded;
const PCG64_MULTIPLIER: u128 = 0x2360_ed05_1fc6_5da4_4385_df64_9fcc_f645;
/// The top 6 bits of the state give the output rotation.
const ROTATION_SHIFT: u32 = 122;
/// `random()` keeps the top 53 bits of an output and scales them by 2^-53.
const UNIT_FLOAT_DROPPED_BITS: u32 = 11;
const UNIT_FLOAT_SCALE: f64 = 1.0 / 9_007_199_254_740_992.0;
/// Above both limits numpy shuffles a tail of the whole population, else it uses Floyd's algorithm.
const TAIL_SHUFFLE_MINIMUM_POPULATION: u32 = 10_000;
const TAIL_SHUFFLE_SAMPLE_DIVISOR: u32 = 50;

#[expect(clippy::cast_possible_truncation, reason = "the low half is what is wanted")]
fn low_word(value: u64) -> u32 {
    value as u32
}

#[expect(clippy::cast_possible_truncation, reason = "the low half is what is wanted")]
fn low_half(value: u128) -> u64 {
    value as u64
}

fn xor_shifted(value: u32) -> u32 {
    value ^ (value >> XOR_SHIFT_BITS)
}

/// The hash of `SeedSequence`: every call also moves its constant on.
struct SeedHash {
    constant: u32,
    multiplier: u32,
}

impl SeedHash {
    fn mix_in(&mut self, value: u32) -> u32 {
        let masked_value = value ^ self.constant;
        self.constant = self.constant.wrapping_mul(self.multiplier);
        xor_shifted(masked_value.wrapping_mul(self.constant))
    }
}

/// `SeedSequence(seed).generate_state(8, uint32)`. A 64-bit seed is at most two entropy words, fewer than the pool.
fn seed_words_of(seed: u64) -> [u32; SEED_WORD_COUNT] {
    let entropy_words = [low_word(seed), low_word(seed >> WORD_BITS), 0, 0];
    let mut pool_hash = SeedHash {
        constant: POOL_HASH_INITIAL_CONSTANT,
        multiplier: POOL_HASH_CONSTANT_MULTIPLIER,
    };
    let mut pool = entropy_words.map(|word| pool_hash.mix_in(word));
    for source_index in 0..ENTROPY_POOL_SIZE {
        let source_value = pool[source_index];
        for (target_index, target) in pool.iter_mut().enumerate() {
            if target_index != source_index {
                let left = POOL_MIX_LEFT_MULTIPLIER.wrapping_mul(*target);
                let right = POOL_MIX_RIGHT_MULTIPLIER.wrapping_mul(pool_hash.mix_in(source_value));
                *target = xor_shifted(left.wrapping_sub(right));
            }
        }
    }
    let mut output_hash = SeedHash {
        constant: OUTPUT_HASH_INITIAL_CONSTANT,
        multiplier: OUTPUT_HASH_CONSTANT_MULTIPLIER,
    };
    std::array::from_fn(|word_index| output_hash.mix_in(pool[word_index % ENTROPY_POOL_SIZE]))
}

pub struct SeededRandomGenerator {
    state: u128,
    increment: u128,
    /// numpy keeps the unused high half of a 64-bit output for the next 32-bit draw.
    spare_word: Option<u32>,
}

impl SeededRandomGenerator {
    #[must_use]
    pub fn new(seed: u64) -> Self {
        let words = seed_words_of(seed);
        let uint64_at = |low_index: usize| u64::from(words[low_index]) | (u64::from(words[low_index + 1]) << WORD_BITS);
        let uint128_at = |high_index: usize| {
            (u128::from(uint64_at(high_index)) << UINT64_BITS) | u128::from(uint64_at(high_index + 2))
        };
        let increment = (uint128_at(4) << 1) | 1;
        let state = increment
            .wrapping_add(uint128_at(0))
            .wrapping_mul(PCG64_MULTIPLIER)
            .wrapping_add(increment);
        Self {
            state,
            increment,
            spare_word: None,
        }
    }

    /// PCG64 XSL-RR: one step, then the two halves of the state xored and rotated.
    fn next_uint64(&mut self) -> u64 {
        self.state = self.state.wrapping_mul(PCG64_MULTIPLIER).wrapping_add(self.increment);
        let rotation = low_word(low_half(self.state >> ROTATION_SHIFT));
        (low_half(self.state >> UINT64_BITS) ^ low_half(self.state)).rotate_right(rotation)
    }

    fn next_uint32(&mut self) -> u32 {
        if let Some(spare_word) = self.spare_word.take() {
            return spare_word;
        }
        let output = self.next_uint64();
        self.spare_word = Some(low_word(output >> WORD_BITS));
        low_word(output)
    }

    /// A float in [0, 1), the stream of numpy's `rng.random()`.
    #[expect(clippy::cast_precision_loss, reason = "53 bits fit a double exactly")]
    pub fn random(&mut self) -> f64 {
        (self.next_uint64() >> UNIT_FLOAT_DROPPED_BITS) as f64 * UNIT_FLOAT_SCALE
    }

    /// Lemire's bounded integer in [0, maximum].
    fn bounded(&mut self, maximum: u32) -> u32 {
        if maximum == 0 {
            return 0;
        }
        let range = u64::from(maximum) + 1;
        let threshold = u64::from(u32::MAX - maximum) % range;
        loop {
            let product = u64::from(self.next_uint32()) * range;
            if u64::from(low_word(product)) >= threshold {
                return low_word(product >> WORD_BITS);
            }
        }
    }

    fn shuffle_from(&mut self, values: &mut [u32], first_index: usize) {
        for index in (first_index..values.len()).rev() {
            let swap_index = self.bounded(u32::try_from(index).unwrap_or(u32::MAX));
            values.swap(swap_index as usize, index);
        }
    }

    /// Distinct integers below the population size, the stream of numpy's `rng.choice(n, size, replace=False)`.
    ///
    /// # Panics
    /// The sample is larger than the population.
    pub fn choice(&mut self, population_size: u32, sample_size: u32) -> Vec<u32> {
        assert!(
            sample_size <= population_size,
            "a sample cannot be larger than its population"
        );
        let first_candidate = population_size - sample_size;
        if population_size > TAIL_SHUFFLE_MINIMUM_POPULATION
            && sample_size > population_size / TAIL_SHUFFLE_SAMPLE_DIVISOR
        {
            let mut population: Vec<u32> = (0..population_size).collect();
            self.shuffle_from(&mut population, first_candidate.max(1) as usize);
            return population.split_off(first_candidate as usize);
        }
        let mut seen_values = HashSet::new();
        let mut sample: Vec<u32> = (first_candidate..population_size)
            .map(|candidate_limit| {
                let drawn = self.bounded(candidate_limit);
                if seen_values.insert(drawn) {
                    drawn
                } else {
                    seen_values.insert(candidate_limit);
                    candidate_limit
                }
            })
            .collect();
        self.shuffle_from(&mut sample, 1);
        sample
    }
}
