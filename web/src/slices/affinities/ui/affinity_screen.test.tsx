import { flush } from 'solid-js';
import { describe, expect, test } from 'vitest';
import { MEDIA_FIELD_NAMES, resolve_label } from '../../../kernel';
import type { label_key } from '../../../kernel';
import { find_labelled_button, read_from_mounted_view } from '../../../kernel/view/mounted_view_test_support';
import { AFFINITY_KINDS } from '../../recommendations';
import type { affinity_ranking_record } from '../../recommendations';
import { AffinityScreen } from './affinity_screen';
import { AFFINITY_SCREEN_CLASS_NAMES } from './affinity_screen_constants';

const RANKINGS: affinity_ranking_record = [
  { group_name: MEDIA_FIELD_NAMES.tags, entries: [{ item_key: 'Time Skip', affinity_value: 1, kind: AFFINITY_KINDS.other, contributes: true }] },
  {
    group_name: MEDIA_FIELD_NAMES.genres,
    entries: [
      { item_key: 'Mystery', affinity_value: 8, kind: AFFINITY_KINDS.favorite, contributes: true },
      { item_key: 'Sports', affinity_value: -6, kind: AFFINITY_KINDS.disliked, contributes: true },
    ],
  },
];

function read_screen<read_result>(read_view: (screen: HTMLElement) => read_result, rankings = RANKINGS): read_result {
  return read_from_mounted_view(() => <AffinityScreen rankings={rankings} />, read_view);
}

function texts_of(screen: HTMLElement, selector: string): string[] {
  return Array.from(screen.querySelectorAll(selector), (element) => element.textContent ?? '');
}

function bar_names(screen: HTMLElement): string[] {
  return texts_of(screen, `.${AFFINITY_SCREEN_CLASS_NAMES.bar_name}`);
}

function pressed_texts(screen: HTMLElement): string[] {
  return texts_of(screen, 'button[aria-pressed="true"]');
}

function press(screen: HTMLElement, button_label: label_key): void {
  find_labelled_button(screen, button_label).click();
  flush();
}

const EVERY_KIND_PRESSED = ['affinity_likes', 'affinity_dislikes', 'affinity_others', 'affinity_mix'] as const;

describe('affinity screen', () => {
  test('starts on the first group of the picker with every kind shown', () => {
    read_screen((screen) => {
      expect(pressed_texts(screen)).toEqual((['feature_genres', ...EVERY_KIND_PRESSED] as const).map(resolve_label));
      expect(bar_names(screen)).toEqual(['Mystery', 'Sports']);
    });
  });

  test('draws each value with its sign and a bar as long as its share', () => {
    read_screen((screen) => {
      expect(texts_of(screen, `.${AFFINITY_SCREEN_CLASS_NAMES.bar_value}`)).toEqual(['+8', '-6']);
      const widths = Array.from(screen.querySelectorAll<HTMLElement>(`.${AFFINITY_SCREEN_CLASS_NAMES.bar_fill}`), (fill) => fill.style.width);
      expect(widths).toEqual(['100%', '75%']);
    });
  });

  test('shows the bars of the group that is pressed', () => {
    read_screen((screen) => {
      press(screen, 'feature_tags');
      expect(bar_names(screen)).toEqual(['Time Skip']);
      expect(pressed_texts(screen)).toContain(resolve_label('feature_tags'));
    });
  });

  test('hides a kind that is turned off and Mix brings every kind back', () => {
    read_screen((screen) => {
      press(screen, 'affinity_dislikes');
      expect(bar_names(screen)).toEqual(['Mystery']);
      expect(pressed_texts(screen)).not.toContain(resolve_label('affinity_mix'));
      press(screen, 'affinity_mix');
      expect(bar_names(screen)).toEqual(['Mystery', 'Sports']);
    });
  });

  test('says so when no bar matches the chosen kinds', () => {
    read_screen((screen) => {
      press(screen, 'affinity_likes');
      press(screen, 'affinity_dislikes');
      expect(bar_names(screen)).toEqual([]);
      expect(screen.textContent).toContain(resolve_label('affinities_empty'));
    });
  });

  test('says so and offers no group when there is no ranking', () => {
    read_screen((screen) => {
      expect(screen.textContent).toContain(resolve_label('affinities_empty'));
      expect(screen.textContent).not.toContain(resolve_label('feature_genres'));
    }, []);
  });
});
