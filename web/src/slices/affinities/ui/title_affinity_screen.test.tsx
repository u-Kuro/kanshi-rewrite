import { flush } from 'solid-js';
import { describe, expect, test } from 'vitest';
import { resolve_label } from '../../../kernel';
import { press_labelled_button, read_from_mounted_view } from '../../../kernel/view/mounted_view_test_support';
import { AFFINITY_KINDS, type affinity_ranking_record } from '../../recommendations';
import { AffinityScreen } from './affinity_screen';
import { TitleAffinityScreen } from './title_affinity_screen';

const WHOLE_RANKING: affinity_ranking_record = [
  {
    group_name: 'genres',
    entries: [
      { item_key: 'Mecha', affinity_value: -6.5, kind: AFFINITY_KINDS.disliked, contributes: true },
      { item_key: 'Drama', affinity_value: 4.25, kind: AFFINITY_KINDS.favorite, contributes: true },
      { item_key: 'Comedy', affinity_value: 1.5, kind: AFFINITY_KINDS.other, contributes: true },
    ],
  },
  { group_name: 'studios', entries: [{ item_key: 'Sunrise', affinity_value: 2, kind: AFFINITY_KINDS.other, contributes: true }] },
];
const OWNED_NAMES = new Map([['genres', ['Comedy', 'Drama', 'Unranked']]]);

const bar_texts = (mount_element: HTMLElement) => Array.from(mount_element.querySelectorAll('li'), (bar_element) => bar_element.textContent);

describe('TitleAffinityScreen', () => {
  test('shows only what the title has, with the values of the home ranking', () => {
    const home_texts = read_from_mounted_view(() => <AffinityScreen rankings={WHOLE_RANKING} />, bar_texts);
    read_from_mounted_view(
      () => <TitleAffinityScreen rankings={WHOLE_RANKING} item_names={OWNED_NAMES} />,
      (mount_element) => {
        expect(mount_element.querySelector('h2')?.textContent).toBe(resolve_label('item_affinities'));
        expect(bar_texts(mount_element)).toStrictEqual(home_texts.slice(1));
        expect(mount_element.textContent).not.toContain(resolve_label('feature_studios'));
        press_labelled_button(mount_element, 'affinity_likes');
        flush();
        expect(bar_texts(mount_element)).toStrictEqual(home_texts.slice(1 + 1));
      },
    );
  });
});
