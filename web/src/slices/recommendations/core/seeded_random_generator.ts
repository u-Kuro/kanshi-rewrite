import { number_at } from './number_access';
import {
  BIGINT_ONE,
  BIGINT_ZERO,
  ENTROPY_POOL_SIZE,
  FLOAT_HIGH_WORD_SCALE,
  FLOAT_LOW_DROPPED_BITS,
  INCREMENT_HIGH_PAIR_INDEX,
  INCREMENT_LOW_PAIR_INDEX,
  INITIAL_STATE_HIGH_PAIR_INDEX,
  INITIAL_STATE_LOW_PAIR_INDEX,
  INVALID_CHOICE_MESSAGE,
  INVALID_SEED_MESSAGE,
  LIMB_BITS,
  LIMB_BITS_AS_BIGINT,
  LIMB_COUNT,
  LIMB_MASK_AS_BIGINT,
  LIMB_MODULUS,
  LIMBS_PER_UINT64,
  LIMBS_PER_WORD,
  MAXIMUM_POPULATION_SIZE,
  NO_SKIPPED_INDEX,
  OUTPUT_HASH_CONSTANT_MULTIPLIER,
  OUTPUT_HASH_INITIAL_CONSTANT,
  PCG64_MULTIPLIER,
  POOL_HASH_CONSTANT_MULTIPLIER,
  POOL_HASH_INITIAL_CONSTANT,
  POOL_MIX_LEFT_MULTIPLIER,
  POOL_MIX_RIGHT_MULTIPLIER,
  ROTATION_SHIFT_IN_TOP_LIMB,
  SEED_SEQUENCE_XOR_SHIFT_BITS,
  SEED_WORD_COUNT,
  STATE_MASK_AS_BIGINT,
  TAIL_SHUFFLE_MINIMUM_POPULATION,
  TAIL_SHUFFLE_SAMPLE_DIVISOR,
  UINT64_BITS_AS_BIGINT,
  UNIT_FLOAT_SCALE,
  WORD_BITS,
  WORD_BITS_AS_BIGINT,
  WORD_MASK,
  WORD_MASK_AS_BIGINT,
  WORD_MODULUS,
  WORDS_PER_UINT64,
} from './seeded_random_generator_constants';

/**
 * Port of the old worker's numpy-compatible generator (numpy.random.default_rng: SeedSequence + PCG64), so a seed gives the same
 * random() and choice(..., replace=False) values as numpy does.
 */
export type seeded_random_generator = {
  /** A float in [0, 1), the same stream as numpy's rng.random(). */
  readonly random: () => number;
  /** sample_size distinct integers from 0 to population_size - 1, the same stream as numpy's rng.choice(n, size, replace=False). */
  readonly choice: (population_size: number, sample_size: number) => Int32Array;
};

type generator_state = {
  readonly state_limbs: Uint16Array;
  readonly increment_limbs: Uint16Array;
  readonly multiplier_limbs: Uint16Array;
  readonly next_state_limbs: Uint16Array;
  output_low: number;
  output_high: number;
  spare_word: number | null;
};

function xor_shifted(value: number): number {
  return (value ^ (value >>> SEED_SEQUENCE_XOR_SHIFT_BITS)) >>> 0;
}

function entropy_words_of(seed: bigint): number[] {
  const entropy_words: number[] = [];
  let remaining_seed = seed;
  do {
    entropy_words.push(Number(remaining_seed & WORD_MASK_AS_BIGINT));
    remaining_seed >>= WORD_BITS_AS_BIGINT;
  } while (remaining_seed > BIGINT_ZERO);
  return entropy_words;
}

/** numpy's SeedSequence(seed).generate_state(8, uint32). */
function seed_words_of(seed: bigint): number[] {
  const entropy_words = entropy_words_of(seed);
  let hash_constant = POOL_HASH_INITIAL_CONSTANT;
  const hash_mix = (value: number): number => {
    const masked_value = value ^ hash_constant;
    hash_constant = Math.imul(hash_constant, POOL_HASH_CONSTANT_MULTIPLIER);
    return xor_shifted(Math.imul(masked_value, hash_constant));
  };
  const mix = (left: number, right: number): number =>
    xor_shifted((Math.imul(POOL_MIX_LEFT_MULTIPLIER, left) - Math.imul(POOL_MIX_RIGHT_MULTIPLIER, right)) | 0);
  const pool: number[] = [];
  for (let pool_index = 0; pool_index < ENTROPY_POOL_SIZE; pool_index += 1) {
    pool.push(hash_mix(entropy_words[pool_index] ?? 0));
  }
  const mix_source_into_pool = (source_value: number, skipped_index: number): void => {
    for (let target_index = 0; target_index < ENTROPY_POOL_SIZE; target_index += 1) {
      if (target_index !== skipped_index) {
        pool[target_index] = mix(number_at(pool, target_index), hash_mix(source_value));
      }
    }
  };
  for (let source_index = 0; source_index < ENTROPY_POOL_SIZE; source_index += 1) {
    mix_source_into_pool(number_at(pool, source_index), source_index);
  }
  for (let entropy_index = ENTROPY_POOL_SIZE; entropy_index < entropy_words.length; entropy_index += 1) {
    mix_source_into_pool(number_at(entropy_words, entropy_index), NO_SKIPPED_INDEX);
  }
  let output_hash_constant = OUTPUT_HASH_INITIAL_CONSTANT;
  const seed_words: number[] = [];
  for (let word_index = 0; word_index < SEED_WORD_COUNT; word_index += 1) {
    const pooled_value = number_at(pool, word_index % ENTROPY_POOL_SIZE) ^ output_hash_constant;
    output_hash_constant = Math.imul(output_hash_constant, OUTPUT_HASH_CONSTANT_MULTIPLIER);
    seed_words.push(xor_shifted(Math.imul(pooled_value, output_hash_constant)));
  }
  return seed_words;
}

function uint64_from_pair(seed_words: readonly number[], pair_index: number): bigint {
  const low_word_index = pair_index * WORDS_PER_UINT64;
  const low_word = BigInt(number_at(seed_words, low_word_index));
  const high_word = BigInt(number_at(seed_words, low_word_index + 1));
  return low_word | (high_word << WORD_BITS_AS_BIGINT);
}

function uint128_from_pairs(seed_words: readonly number[], high_pair_index: number, low_pair_index: number): bigint {
  return (uint64_from_pair(seed_words, high_pair_index) << UINT64_BITS_AS_BIGINT) | uint64_from_pair(seed_words, low_pair_index);
}

function limbs_of(value: bigint): Uint16Array {
  const limbs = new Uint16Array(LIMB_COUNT);
  for (let limb_index = 0; limb_index < limbs.length; limb_index += 1) {
    limbs[limb_index] = Number((value >> (BigInt(limb_index) * LIMB_BITS_AS_BIGINT)) & LIMB_MASK_AS_BIGINT);
  }
  return limbs;
}

function create_generator_state(seed_words: readonly number[]): generator_state {
  const initial_state = uint128_from_pairs(seed_words, INITIAL_STATE_HIGH_PAIR_INDEX, INITIAL_STATE_LOW_PAIR_INDEX);
  const increment_seed = uint128_from_pairs(seed_words, INCREMENT_HIGH_PAIR_INDEX, INCREMENT_LOW_PAIR_INDEX);
  const increment = ((increment_seed << BIGINT_ONE) | BIGINT_ONE) & STATE_MASK_AS_BIGINT;
  return {
    state_limbs: limbs_of((((increment + initial_state) * PCG64_MULTIPLIER) + increment) & STATE_MASK_AS_BIGINT),
    increment_limbs: limbs_of(increment),
    multiplier_limbs: limbs_of(PCG64_MULTIPLIER),
    next_state_limbs: new Uint16Array(LIMB_COUNT),
    output_low: 0,
    output_high: 0,
    spare_word: null,
  };
}

function folded_limb(limbs: Uint16Array, limb_index: number): number {
  return number_at(limbs, limb_index) ^ number_at(limbs, limb_index + LIMBS_PER_UINT64);
}

function folded_word(limbs: Uint16Array, first_limb_index: number): number {
  return ((folded_limb(limbs, first_limb_index + 1) << LIMB_BITS) | folded_limb(limbs, first_limb_index)) >>> 0;
}

/** PCG64 XSL-RR: xor the two 64-bit halves of the state, then rotate right by the top 6 state bits. */
function store_rotated_output(generator: generator_state): void {
  let low_word = folded_word(generator.state_limbs, 0);
  let high_word = folded_word(generator.state_limbs, LIMBS_PER_WORD);
  let rotation = number_at(generator.state_limbs, LIMB_COUNT - 1) >>> ROTATION_SHIFT_IN_TOP_LIMB;
  if (rotation >= WORD_BITS) {
    [low_word, high_word] = [high_word, low_word];
    rotation -= WORD_BITS;
  }
  if (rotation > 0) {
    const complement = WORD_BITS - rotation;
    [low_word, high_word] = [
      ((low_word >>> rotation) | (high_word << complement)) >>> 0,
      ((high_word >>> rotation) | (low_word << complement)) >>> 0,
    ];
  }
  generator.output_low = low_word;
  generator.output_high = high_word;
}

/** One 64-bit output into output_high and output_low: state = state * multiplier + increment, in 16-bit limbs. */
function advance_generator(generator: generator_state): void {
  let carry = 0;
  for (let limb_index = 0; limb_index < LIMB_COUNT; limb_index += 1) {
    let column_sum = number_at(generator.increment_limbs, limb_index) + carry;
    for (let term_index = 0; term_index <= limb_index; term_index += 1) {
      column_sum += number_at(generator.state_limbs, term_index) * number_at(generator.multiplier_limbs, limb_index - term_index);
    }
    generator.next_state_limbs[limb_index] = column_sum % LIMB_MODULUS;
    carry = Math.floor(column_sum / LIMB_MODULUS);
  }
  generator.state_limbs.set(generator.next_state_limbs);
  store_rotated_output(generator);
}

function read_unit_float(generator: generator_state): number {
  advance_generator(generator);
  return (generator.output_high * FLOAT_HIGH_WORD_SCALE + (generator.output_low >>> FLOAT_LOW_DROPPED_BITS)) * UNIT_FLOAT_SCALE;
}

/** numpy keeps the unused high half of a 64-bit output for the next 32-bit draw. */
function read_uint32(generator: generator_state): number {
  if (generator.spare_word !== null) {
    const spare_word = generator.spare_word;
    generator.spare_word = null;
    return spare_word;
  }
  advance_generator(generator);
  generator.spare_word = generator.output_high;
  return generator.output_low;
}

/** Lemire's bounded integer in [0, maximum], with the 32 x 32 bit product split into 16-bit halves so it stays an exact double. */
function read_bounded(generator: generator_state, maximum: number): number {
  if (maximum === 0) {
    return 0;
  }
  const range = maximum + 1;
  const threshold = (WORD_MASK - maximum) % range;
  for (;;) {
    const word = read_uint32(generator);
    const low_product = (word % LIMB_MODULUS) * range;
    const high_product = Math.floor(word / LIMB_MODULUS) * range;
    const leftover = ((high_product % LIMB_MODULUS) * LIMB_MODULUS + low_product) % WORD_MODULUS;
    if (leftover >= threshold) {
      return Math.floor((high_product + Math.floor(low_product / LIMB_MODULUS)) / LIMB_MODULUS);
    }
  }
}

function shuffle_from(generator: generator_state, values: Int32Array, first_index: number): void {
  for (let index = values.length - 1; index >= first_index; index -= 1) {
    const swap_index = read_bounded(generator, index);
    const swapped_value = number_at(values, swap_index);
    values[swap_index] = number_at(values, index);
    values[index] = swapped_value;
  }
}

function validate_choice_sizes(population_size: number, sample_size: number): void {
  const is_valid =
    Number.isInteger(population_size) &&
    Number.isInteger(sample_size) &&
    sample_size >= 0 &&
    sample_size <= population_size &&
    population_size <= MAXIMUM_POPULATION_SIZE;
  if (!is_valid) {
    throw new RangeError(INVALID_CHOICE_MESSAGE);
  }
}

function choose_by_tail_shuffle(generator: generator_state, population_size: number, kept_tail_size: number): Int32Array {
  const population = new Int32Array(population_size);
  for (let value = 0; value < population_size; value += 1) {
    population[value] = value;
  }
  shuffle_from(generator, population, Math.max(population_size - kept_tail_size, 1));
  return population.slice(population_size - kept_tail_size);
}

function choose_by_floyd(generator: generator_state, population_size: number, floyd_sample_size: number): Int32Array {
  const seen_values = new Set<number>();
  const sample = new Int32Array(floyd_sample_size);
  for (let candidate_limit = population_size - floyd_sample_size; candidate_limit < population_size; candidate_limit += 1) {
    let value = read_bounded(generator, candidate_limit);
    if (seen_values.has(value)) {
      value = candidate_limit;
    }
    seen_values.add(value);
    sample[candidate_limit - population_size + floyd_sample_size] = value;
  }
  shuffle_from(generator, sample, 1);
  return sample;
}

function choose_without_replacement(generator: generator_state, population_size: number, sample_size: number): Int32Array {
  validate_choice_sizes(population_size, sample_size);
  const uses_tail_shuffle =
    population_size > TAIL_SHUFFLE_MINIMUM_POPULATION && sample_size > Math.floor(population_size / TAIL_SHUFFLE_SAMPLE_DIVISOR);
  return uses_tail_shuffle
    ? choose_by_tail_shuffle(generator, population_size, sample_size)
    : choose_by_floyd(generator, population_size, sample_size);
}

function valid_seed_of(seed: number | bigint): bigint {
  const is_valid = typeof seed === 'bigint' ? seed >= BIGINT_ZERO : Number.isSafeInteger(seed) && seed >= 0;
  if (!is_valid) {
    throw new RangeError(INVALID_SEED_MESSAGE);
  }
  return BigInt(seed);
}

function random_seed(): number {
  return number_at(crypto.getRandomValues(new Uint32Array(1)), 0);
}

/** A null seed draws a fresh 32-bit seed from the platform's secure random source. */
export function create_seeded_random_generator(seed: number | bigint | null): seeded_random_generator {
  const generator = create_generator_state(seed_words_of(valid_seed_of(seed ?? random_seed())));
  return {
    random: () => read_unit_float(generator),
    choice: (population_size, sample_size) => choose_without_replacement(generator, population_size, sample_size),
  };
}
