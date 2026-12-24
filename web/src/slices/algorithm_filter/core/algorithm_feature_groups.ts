import { ALGORITHM_FEATURES } from './algorithm_features';
import type { algorithm_feature_name } from './algorithm_features';

/**
 * The groups of filters.md section 4: a group toggle sets all of its members, a feature toggle sets one. A feature may stand in no group.
 * The members match the groups of the old recommender, except that length also holds duration (filters.md section 2).
 */
export const ALGORITHM_FEATURE_GROUPS = {
  identity: [ALGORITHM_FEATURES.media_type, ALGORITHM_FEATURES.format],
  origin: [ALGORITHM_FEATURES.origin],
  content: [ALGORITHM_FEATURES.genres, ALGORITHM_FEATURES.tags],
  production: [ALGORITHM_FEATURES.studios_main, ALGORITHM_FEATURES.studios_credited],
  production_breadth: [ALGORITHM_FEATURES.studios_main_count, ALGORITHM_FEATURES.studios_credited_count],
  relations_breadth: [ALGORITHM_FEATURES.relations_count],
  length: [ALGORITHM_FEATURES.episodes, ALGORITHM_FEATURES.chapters, ALGORITHM_FEATURES.volumes, ALGORITHM_FEATURES.duration],
  content_breadth: [ALGORITHM_FEATURES.genres_count, ALGORITHM_FEATURES.tags_count],
} as const satisfies Record<string, readonly algorithm_feature_name[]>;

export type algorithm_feature_group_name = keyof typeof ALGORITHM_FEATURE_GROUPS;
