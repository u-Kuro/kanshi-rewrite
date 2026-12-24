import { describe, expect, test } from 'vitest';
import { MIXED_PRESSED_STATE } from '../../../kernel/view/toggle_button_constants';
import { ALGORITHM_FEATURES, ALGORITHM_FEATURE_NAMES } from './algorithm_features';
import { ALGORITHM_FILTER_SECTIONS, included_state_of } from './algorithm_filter_sections';

const CONTENT_FEATURES = [ALGORITHM_FEATURES.genres, ALGORITHM_FEATURES.tags];

describe('algorithm filter sections', () => {
  test('list every feature exactly once', () => {
    const listed_features = ALGORITHM_FILTER_SECTIONS.flatMap((section) => section.feature_names);
    expect([...listed_features].sort()).toEqual([...ALGORITHM_FEATURE_NAMES].sort());
  });

  test('tell whether all, none or some of the features are included', () => {
    expect(included_state_of(CONTENT_FEATURES, [])).toBe(true);
    expect(included_state_of(CONTENT_FEATURES, [ALGORITHM_FEATURES.tags])).toBe(MIXED_PRESSED_STATE);
    expect(included_state_of(CONTENT_FEATURES, CONTENT_FEATURES)).toBe(false);
  });
});
