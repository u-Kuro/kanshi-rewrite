import type { algorithm_feature_name } from '../../algorithm_filter';
import { cluster_pair_names } from './cluster_keys';
import { NUMBER_COLUMNS } from './feature_constants';
import { is_leaf_formula } from './feature_encoder_constants';
import type { affinity_formula } from './feature_encoder_constants';

/** What leaves the model with the excluded features: each column or base itself, and the clusterings of an excluded number. */
export function excluded_base_names(excluded_features: readonly algorithm_feature_name[]): ReadonlySet<string> {
  const excluded_names = new Set<string>(excluded_features);
  const clustering_names = NUMBER_COLUMNS.filter((column_name) => excluded_names.has(column_name)).flatMap((column_name) => cluster_pair_names(column_name));
  return new Set([...excluded_names, ...clustering_names]);
}

/** A group formula leaves the model only when every base it combines has left. */
export function is_formula_excluded(formula: affinity_formula, excluded_names: ReadonlySet<string>): boolean {
  return is_leaf_formula(formula) ? excluded_names.has(formula) : formula.every((member) => is_formula_excluded(member, excluded_names));
}
