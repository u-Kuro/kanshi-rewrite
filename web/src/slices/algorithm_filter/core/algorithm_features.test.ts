import { describe, expect, it } from 'vitest';
import { ALGORITHM_FEATURE_GROUPS } from './algorithm_feature_groups';
import { list_included_algorithm_features } from './algorithm_feature_selection';
import { ALGORITHM_FEATURE_NAMES, ALGORITHM_FEATURES } from './algorithm_features';

const OFFERED_FEATURE_COUNT = 24;
const DROPPED_ORIGIN_PREFIX = 'origin_';

describe('algorithm feature vocabulary', () => {
  it('offers 13 number, 6 categorical and 5 value features, each name once', () => {
    expect(ALGORITHM_FEATURE_NAMES).toHaveLength(OFFERED_FEATURE_COUNT);
    expect(new Set(ALGORITHM_FEATURE_NAMES).size).toBe(OFFERED_FEATURE_COUNT);
  });

  it('does not offer the origin columns that the single origin feature replaces', () => {
    expect(ALGORITHM_FEATURE_NAMES.filter((feature_name) => feature_name.startsWith(DROPPED_ORIGIN_PREFIX))).toEqual([]);
  });

  it.each(Object.entries(ALGORITHM_FEATURE_GROUPS))('the %s group lists only offered features, each once', (group_name, group_members) => {
    expect(new Set(group_members).size, group_name).toBe(group_members.length);
    for (const group_member of group_members) {
      expect(ALGORITHM_FEATURE_NAMES, group_name).toContain(group_member);
    }
  });

  it('lists every feature as included when nothing is excluded', () => {
    expect(list_included_algorithm_features([])).toEqual(ALGORITHM_FEATURE_NAMES);
  });

  it('leaves out only the excluded features', () => {
    const excluded_features = [ALGORITHM_FEATURES.tags, ALGORITHM_FEATURES.weighted_score];
    const included_features = list_included_algorithm_features(excluded_features);
    for (const excluded_feature of excluded_features) {
      expect(included_features).not.toContain(excluded_feature);
    }
    expect(included_features).toHaveLength(ALGORITHM_FEATURE_NAMES.length - excluded_features.length);
  });
});
