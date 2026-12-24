import { Show } from 'solid-js';
import { AffinityScreen } from '../slices/affinities';
import { read_recommendations } from '../slices/recommendations';
import type { menu_screen_props } from './home_types';
import { create_stored_value } from './stored_value';

/** The ranked affinities of the last recommendation run. */
export function AffinitiesMenuScreen(props: menu_screen_props) {
  const database = props.database;
  const [recommendations] = create_stored_value(() => read_recommendations(database));
  return <Show when={recommendations()}>{(stored_run) => <AffinityScreen rankings={stored_run().rankings} />}</Show>;
}
