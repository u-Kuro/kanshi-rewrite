import { expect, test, vi } from 'vitest';
import { FEATURE_LABEL_KEYS, MEDIA_FIELD_NAMES } from '../kernel';
import { install_dialog_stand_in } from '../kernel/view/dialog_test_support';
import { mount_view, press_labelled_button, query_labelled_button } from '../kernel/view/mounted_view_test_support';
import { ALGORITHM_FEATURE_NAMES, read_excluded_algorithm_features } from '../slices/algorithm_filter';
import { AFFINITY_KINDS, replace_recommendations, type affinity_ranking_record } from '../slices/recommendations';
import { HomeMenu } from './home_menu';
import { BARE_SUMMARY, open_home_database } from './home_test_support';

const RANKED_GENRE = 'Iyashikei';
const RANKED_VALUE = 3;
const RANKINGS: affinity_ranking_record = [
  { group_name: MEDIA_FIELD_NAMES.genres, entries: [{ item_key: RANKED_GENRE, affinity_value: RANKED_VALUE, kind: AFFINITY_KINDS.favorite, contributes: true }] },
];

test('the menu opens the affinities of the stored run', async () => {
  install_dialog_stand_in();
  const database = await open_home_database();
  await replace_recommendations(database, BARE_SUMMARY, [], RANKINGS, []);
  const { container_element, dispose } = mount_view(() => <HomeMenu database={database} on_change={vi.fn()} />);
  try {
    press_labelled_button(container_element, 'affinities_view');
    await vi.waitFor(() => expect(container_element.querySelector('dialog')?.textContent).toContain(RANKED_GENRE));
    press_labelled_button(container_element, 'close_action');
    await vi.waitFor(() => expect(container_element.querySelector('dialog')).toBeNull());
  } finally {
    dispose();
  }
});

test('the menu opens the algorithm filter and a press is stored', async () => {
  install_dialog_stand_in();
  const database = await open_home_database();
  const [feature_name] = ALGORITHM_FEATURE_NAMES;
  if (feature_name === undefined) {
    throw new Error('The model has features to filter');
  }
  const feature_label = FEATURE_LABEL_KEYS[feature_name];
  const { container_element, dispose } = mount_view(() => <HomeMenu database={database} on_change={vi.fn()} />);
  try {
    press_labelled_button(container_element, 'algorithm_filter_view');
    await vi.waitFor(() => expect(query_labelled_button(container_element, feature_label)).toBeDefined());
    press_labelled_button(container_element, feature_label);
    await vi.waitFor(async () => expect(await read_excluded_algorithm_features(database)).toEqual([feature_name]));
  } finally {
    dispose();
  }
});
