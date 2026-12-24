export const STATISTIC_MEAN = 'mean';
export const STATISTIC_MIN = 'min';
export const STATISTIC_MAX = 'max';

/** The ways a group of affinities is combined, in column order (old STATS). */
export const COMBINATION_STATISTICS = [STATISTIC_MEAN, STATISTIC_MIN, STATISTIC_MAX] as const;
export type combination_statistic = (typeof COMBINATION_STATISTICS)[number];
