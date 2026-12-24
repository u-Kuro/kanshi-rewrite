import { Show } from 'solid-js';
import { read_excluded_algorithm_features, set_algorithm_features_excluded, type algorithm_feature_name } from '../slices/algorithm_filter';
import { AlgorithmFilterScreen } from '../slices/algorithm_filter/ui';
import type { menu_screen_props } from './home_types';
import { create_stored_value } from './stored_value';

/** The algorithm filter over the stored exclusions. Each press is saved, then read back. */
export function AlgorithmFilterMenuScreen(props: menu_screen_props) {
  const database = props.database;
  const [excluded_features, reload_excluded_features] = create_stored_value(() => read_excluded_algorithm_features(database));
  async function save_exclusion(feature_names: readonly algorithm_feature_name[], is_excluded: boolean): Promise<void> {
    await set_algorithm_features_excluded(database, feature_names, is_excluded);
    await reload_excluded_features();
  }
  return (
    <Show when={excluded_features()}>
      {(stored_exclusions) => (
        <AlgorithmFilterScreen excluded_features={stored_exclusions()} on_set_excluded={(feature_names, is_excluded) => void save_exclusion(feature_names, is_excluded)} />
      )}
    </Show>
  );
}
