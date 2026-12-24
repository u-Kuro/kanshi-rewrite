import type { label_key } from '../../../kernel';
import { MIXED_PRESSED_STATE } from '../../../kernel/view/toggle_button_constants';
import { ALGORITHM_FEATURE_GROUPS } from './algorithm_feature_groups';
import type { algorithm_feature_group_name } from './algorithm_feature_groups';
import { ALGORITHM_FEATURE_NAMES } from './algorithm_features';
import type { algorithm_feature_name } from './algorithm_features';

export interface algorithm_filter_section {
  readonly label: label_key;
  readonly feature_names: readonly algorithm_feature_name[];
  readonly has_group_toggle: boolean;
}

const ALGORITHM_GROUP_LABEL_KEYS = {
  identity: 'algorithm_group_identity',
  origin: 'algorithm_group_origin',
  content: 'algorithm_group_content',
  production: 'algorithm_group_production',
  production_breadth: 'algorithm_group_production_breadth',
  relations_breadth: 'algorithm_group_relations_breadth',
  length: 'algorithm_group_length',
  content_breadth: 'algorithm_group_content_breadth',
} as const satisfies Readonly<Record<algorithm_feature_group_name, label_key>>;

const GROUPED_FEATURES = new Set<algorithm_feature_name>(Object.values(ALGORITHM_FEATURE_GROUPS).flat());

/** One section per group, then the features that stand in no group, which have no group toggle. */
export const ALGORITHM_FILTER_SECTIONS: readonly algorithm_filter_section[] = [
  ...(Object.keys(ALGORITHM_FEATURE_GROUPS) as algorithm_feature_group_name[]).map((group_name) => ({
    label: ALGORITHM_GROUP_LABEL_KEYS[group_name],
    feature_names: ALGORITHM_FEATURE_GROUPS[group_name],
    has_group_toggle: true,
  })),
  {
    label: 'algorithm_group_other',
    feature_names: ALGORITHM_FEATURE_NAMES.filter((feature_name) => !GROUPED_FEATURES.has(feature_name)),
    has_group_toggle: false,
  },
];

/** True when every feature is included, false when none is, otherwise mixed. */
export function included_state_of(
  feature_names: readonly algorithm_feature_name[],
  excluded_features: readonly algorithm_feature_name[],
): boolean | typeof MIXED_PRESSED_STATE {
  const excluded_count = feature_names.filter((feature_name) => excluded_features.includes(feature_name)).length;
  if (excluded_count === 0) {
    return true;
  }
  return excluded_count === feature_names.length ? false : MIXED_PRESSED_STATE;
}
