import { Show } from 'solid-js';
import { read_custom_dislikes, remove_custom_dislike, save_custom_dislike, type custom_dislike_field_name } from '../slices/custom_dislikes';
import { CustomDislikesScreen } from '../slices/custom_dislikes/ui';
import { list_set_filter_values, load_media_library, SET_FILTER_FIELD_NAMES } from '../slices/media_list';
import type { menu_screen_props } from './home_types';
import { create_stored_value } from './stored_value';

/** The stored custom dislikes, offering the values the catalog holds. Every change also reaches the home list. */
export function CustomDislikesMenuScreen(props: menu_screen_props) {
  const database = props.database;
  const [dislikes, reload_dislikes] = create_stored_value(() => read_custom_dislikes(database));
  const [library] = create_stored_value(() => load_media_library(database));
  function offered_values(field_name: custom_dislike_field_name): readonly string[] {
    const set_field_name = SET_FILTER_FIELD_NAMES.find((candidate_name) => candidate_name === field_name);
    return set_field_name === undefined ? [] : list_set_filter_values(set_field_name, library()?.subjects ?? []);
  }
  async function finish_write(write: Promise<void>): Promise<void> {
    await write;
    await reload_dislikes();
    props.on_change();
  }
  return (
    <Show when={dislikes()}>
      {(stored_dislikes) => (
        <CustomDislikesScreen
          dislikes={stored_dislikes()}
          value_options={offered_values}
          on_save={(record) => void finish_write(save_custom_dislike(database, record))}
          on_remove={(field_name) => void finish_write(remove_custom_dislike(database, field_name))}
        />
      )}
    </Show>
  );
}
