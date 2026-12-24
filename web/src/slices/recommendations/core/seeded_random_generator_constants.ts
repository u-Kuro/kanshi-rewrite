/** numpy's default_rng(seed) is a PCG64 generator seeded through SeedSequence. These are the constants of both, one place, no repeated number. */
export const BIGINT_ZERO = 0n;
export const BIGINT_ONE = 1n;
export const WORD_BITS = 32;
export const HALF_WORD_BITS = 16;
export const UINT64_BITS = 64;
export const STATE_BITS = 128;
/** The largest unsigned 32-bit word and 16-bit limb; adding one gives the modulus. */
export const WORD_MASK = 0xffffffff;
export const WORD_MODULUS = WORD_MASK + 1;
export const LIMB_MASK = 0xffff;
export const LIMB_MODULUS = LIMB_MASK + 1;
/** Int32Array holds the sampled values, so the largest value (population size - 1) must be at most the largest int32. */
export const INT32_MAXIMUM = WORD_MASK >>> 1;
export const MAXIMUM_POPULATION_SIZE = INT32_MAXIMUM + 1;
export const WORDS_PER_UINT64 = UINT64_BITS / WORD_BITS;

/** The 128-bit PCG64 state is held as 16-bit limbs so every product of two limbs stays an exact double (far faster than BigInt). */
export const LIMB_BITS = HALF_WORD_BITS;
export const LIMB_COUNT = STATE_BITS / LIMB_BITS;
export const LIMBS_PER_WORD = WORD_BITS / LIMB_BITS;
export const LIMBS_PER_UINT64 = UINT64_BITS / LIMB_BITS;

export const WORD_MASK_AS_BIGINT = BigInt(WORD_MASK);
export const WORD_BITS_AS_BIGINT = BigInt(WORD_BITS);
export const UINT64_BITS_AS_BIGINT = BigInt(UINT64_BITS);
export const LIMB_BITS_AS_BIGINT = BigInt(LIMB_BITS);
export const LIMB_MASK_AS_BIGINT = BigInt(LIMB_MASK);
export const STATE_MASK_AS_BIGINT = (BIGINT_ONE << BigInt(STATE_BITS)) - BIGINT_ONE;

/** SeedSequence: an entropy pool of 4 words is mixed, then 8 words are generated (4 uint64 values for PCG64). */
export const ENTROPY_POOL_SIZE = 4;
export const SEED_WORD_COUNT = 8;
/** The entropy words after the first four are mixed into every pool slot. */
export const NO_SKIPPED_INDEX = -1;
export const SEED_SEQUENCE_XOR_SHIFT_BITS = HALF_WORD_BITS;
export const POOL_HASH_INITIAL_CONSTANT = 0x43b0d7e5;
export const POOL_HASH_CONSTANT_MULTIPLIER = 0x931e8875;
export const POOL_MIX_LEFT_MULTIPLIER = 0xca01f9dd;
export const POOL_MIX_RIGHT_MULTIPLIER = 0x4973f715;
export const OUTPUT_HASH_INITIAL_CONSTANT = 0x8b51f9dd;
export const OUTPUT_HASH_CONSTANT_MULTIPLIER = 0x58f38ded;

/** PCG64 seeding: the four generated uint64 values are (initial state high, low) and (increment high, low). */
export const PCG64_MULTIPLIER = 0x2360ed051fc65da44385df649fccf645n;
export const INITIAL_STATE_HIGH_PAIR_INDEX = 0;
export const INITIAL_STATE_LOW_PAIR_INDEX = 1;
export const INCREMENT_HIGH_PAIR_INDEX = INITIAL_STATE_LOW_PAIR_INDEX + 1;
export const INCREMENT_LOW_PAIR_INDEX = INCREMENT_HIGH_PAIR_INDEX + 1;

/** PCG64 XSL-RR output: a 6-bit rotation read from the top bits of the state. */
export const ROTATION_BITS = 6;
export const ROTATION_SHIFT_IN_TOP_LIMB = LIMB_BITS - ROTATION_BITS;

/** random(): the top 53 bits of the 64-bit output, scaled into [0, 1). */
export const FLOAT_MANTISSA_BITS = 53;
export const FLOAT_HIGH_WORD_BITS = FLOAT_MANTISSA_BITS - WORD_BITS;
export const FLOAT_LOW_DROPPED_BITS = WORD_BITS - FLOAT_HIGH_WORD_BITS;
/** 2 ** 21: the largest word shifted right by the dropped bits is 2 ** 21 - 1. */
export const FLOAT_HIGH_WORD_SCALE = (WORD_MASK >>> FLOAT_LOW_DROPPED_BITS) + 1;
/** 2 ** -53, exact: the reciprocal of a power of two. */
export const UNIT_FLOAT_SCALE = 1 / (FLOAT_HIGH_WORD_SCALE * WORD_MODULUS);

/** choice(n, size, replace=False): numpy shuffles a tail of the whole population above these limits, else uses Floyd's algorithm. */
export const TAIL_SHUFFLE_MINIMUM_POPULATION = 10000;
export const TAIL_SHUFFLE_SAMPLE_DIVISOR = 50;

export const INVALID_SEED_MESSAGE = 'seed must be a non-negative safe integer or bigint';
export const INVALID_CHOICE_MESSAGE = 'choice needs integer sizes with 0 <= sample_size <= population_size <= MAXIMUM_POPULATION_SIZE';
export const INDEX_OUT_OF_RANGE_MESSAGE = 'index is outside its array';
