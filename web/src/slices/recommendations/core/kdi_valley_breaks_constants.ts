/** The old worker fitted at most 100000 values; more values are sampled without replacement. */
export const KDI_DEFAULT_MAXIMUM_FIT_COUNT = 100_000;
/** The old worker seeded its generator with 0 unless told otherwise. */
export const KDI_DEFAULT_SEED = 0;
/** Jitter mode that adds noise only when every fitted value is a whole number. */
export const KDI_JITTER_AUTO = 'auto';
export const KDI_VALUES_EMPTY_MESSAGE = 'values must contain at least one item';
export const KDI_VALUES_NOT_FINITE_MESSAGE = 'values must not contain NaN or infinity';
export const KDI_MAXIMUM_FIT_COUNT_MESSAGE = 'maximum_fit_count must be a positive integer';
