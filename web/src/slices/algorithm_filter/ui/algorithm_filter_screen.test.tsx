import { createSignal, flush } from 'solid-js';
import { describe, expect, test } from 'vitest';
import { resolve_label } from '../../../kernel';
import type { label_key } from '../../../kernel';
import { find_labelled_button, read_from_mounted_view } from '../../../kernel/view/mounted_view_test_support';
import { MIXED_PRESSED_STATE } from '../../../kernel/view/toggle_button_constants';
import { ALGORITHM_FEATURES, ALGORITHM_FEATURE_NAMES } from '../core/algorithm_features';
import type { algorithm_feature_name } from '../core/algorithm_features';
import { ALGORITHM_FILTER_SECTIONS } from '../core/algorithm_filter_sections';
import { AlgorithmFilterScreen } from './algorithm_filter_screen';

type exclusion_change = readonly [readonly algorithm_feature_name[], boolean];

const CONTENT_FEATURES = [ALGORITHM_FEATURES.genres, ALGORITHM_FEATURES.tags];

/** Mounts the screen over a list of exclusions that follows its changes, as the store does. */
function read_screen(read_view: (screen: HTMLElement, changes: readonly exclusion_change[]) => void): void {
  const [excluded_features, set_excluded_features] = createSignal<readonly algorithm_feature_name[]>([]);
  const changes: exclusion_change[] = [];
  function record_change(feature_names: readonly algorithm_feature_name[], is_excluded: boolean): void {
    changes.push([feature_names, is_excluded]);
    const other_features = excluded_features().filter((feature_name) => !feature_names.includes(feature_name));
    set_excluded_features(is_excluded ? [...other_features, ...feature_names] : other_features);
  }
  read_from_mounted_view(
    () => <AlgorithmFilterScreen excluded_features={excluded_features()} on_set_excluded={record_change} />,
    (screen) => read_view(screen, changes),
  );
}

function press(screen: HTMLElement, button_label: label_key): void {
  find_labelled_button(screen, button_label).click();
  flush();
}

function pressed_of(screen: HTMLElement, button_label: label_key): string | null {
  return find_labelled_button(screen, button_label).getAttribute('aria-pressed');
}

describe('algorithm filter screen', () => {
  test('offers every group and every feature, all included at first', () => {
    read_screen((screen) => {
      const states = Array.from(screen.querySelectorAll('button'), (button) => button.getAttribute('aria-pressed'));
      const group_count = ALGORITHM_FILTER_SECTIONS.filter((section) => section.has_group_toggle).length;
      expect(states).toEqual(new Array(group_count + ALGORITHM_FEATURE_NAMES.length).fill(String(true)));
    });
  });

  test('leaves one feature out and marks its group as mixed', () => {
    read_screen((screen, changes) => {
      press(screen, 'feature_genres');
      expect(changes).toEqual([[[ALGORITHM_FEATURES.genres], true]]);
      expect(pressed_of(screen, 'feature_genres')).toBe(String(false));
      expect(pressed_of(screen, 'algorithm_group_content')).toBe(MIXED_PRESSED_STATE);
    });
  });

  test('a mixed group takes its members back and a full group leaves them all out', () => {
    read_screen((screen, changes) => {
      press(screen, 'feature_genres');
      press(screen, 'algorithm_group_content');
      press(screen, 'algorithm_group_content');
      expect(changes.slice(1)).toEqual([
        [CONTENT_FEATURES, false],
        [CONTENT_FEATURES, true],
      ]);
      expect(pressed_of(screen, 'feature_tags')).toBe(String(false));
      expect(pressed_of(screen, 'algorithm_group_content')).toBe(String(false));
    });
  });

  test('heads the features outside every group instead of giving them a group button', () => {
    read_screen((screen) => {
      const headings = Array.from(screen.querySelectorAll('h3'), (heading) => heading.textContent);
      expect(headings).toEqual([resolve_label('algorithm_group_other')]);
    });
  });
});
