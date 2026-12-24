import { ALGORITHM_FEATURE_NAMES } from './algorithm_features';
import type { algorithm_feature_name } from './algorithm_features';

/** The features the model trains on: the whole vocabulary minus the excluded ones, in vocabulary order. */
export function list_included_algorithm_features(excluded_features: readonly algorithm_feature_name[]): algorithm_feature_name[] {
  const excluded_feature_set = new Set<algorithm_feature_name>(excluded_features);
  return ALGORITHM_FEATURE_NAMES.filter((candidate_feature) => !excluded_feature_set.has(candidate_feature));
}
