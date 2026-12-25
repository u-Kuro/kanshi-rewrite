import { createMemo, createSignal, onCleanup, Show } from 'solid-js';
import { resolve_label } from '../kernel';
import { read_airing_rows } from '../slices/airing';
import { ensure_category_list } from '../slices/categories';
import { read_custom_dislikes } from '../slices/custom_dislikes';
import { apply_entry_refresh_to_library, load_media_library } from '../slices/media_list';
import { DEFAULT_CATEGORY_ID, NO_CHOSEN_CATEGORY_ID } from './home_constants';
import { HomeList } from './home_list';
import { HomeMenu } from './home_menu';
import type { home_data, home_selection, watching_home_screen_props } from './home_types';
import { create_stored_value } from './stored_value';

async function load_home_data(database: IDBDatabase): Promise<home_data> {
  const [categories, library, custom_dislikes, airing_rows] = await Promise.all([
    ensure_category_list({ database, category_id: DEFAULT_CATEGORY_ID, name: resolve_label('default_category_name') }),
    load_media_library(database),
    read_custom_dislikes(database),
    read_airing_rows(database),
  ]);
  return { categories, library, custom_dislikes, airing_rows };
}

export function HomeScreen(props: watching_home_screen_props) {
  // The database of one home screen never changes, so reading it once here is right.
  const database = props.database;
  const [home_data, reload_home_data] = create_stored_value(() => load_home_data(database));

  onCleanup(props.watch_data_changes(() => void reload_home_data()));
  // What the screen shows: the loaded library with later quiet refreshes laid over it, replaced by the next load.
  const [shown_library, set_shown_library] = createSignal(() => home_data()?.library);
  onCleanup(props.watch_refreshed_entries((refreshed) => void set_shown_library((library) => library && apply_entry_refresh_to_library(library, refreshed))));
  /** The list is ordered and filtered by what was loaded, so that a refresh never moves it; its values are the shown ones. */
  const home_views = createMemo(() => {
    const loaded = home_data();
    const library = shown_library();
    return loaded && library && { loaded, shown: { ...loaded, library } };
  });
  const [chosen_category_id, set_chosen_category_id] = createSignal(NO_CHOSEN_CATEGORY_ID);
  const shown_home = createMemo((): home_selection | undefined => {
    const views = home_views();
    return (
      views && {
        trailer_services: props.trailer_services,
        read_now: props.read_now,
        save_list_change: props.save_list_change,
        refresh_scheduler: props.refresh_scheduler,
        refresh_airing_window: props.refresh_airing_window,
        home_contents: views.shown,
        chosen_category_id: chosen_category_id(),
      }
    );
  });

  return (
    <>
      <HomeMenu database={props.database} shown_home={shown_home()} on_change={() => void reload_home_data()} />
      <Show when={home_views()}>
        {(views) => (
          <HomeList
            database={props.database}
            trailer_services={props.trailer_services}
            read_now={props.read_now}
            save_list_change={props.save_list_change}
            data={views().loaded}
            shown_data={views().shown}
            refresh_scheduler={props.refresh_scheduler}
            on_change={() => void reload_home_data()}
            chosen_category_id={chosen_category_id()}
            on_choose_category={(category_id) => set_chosen_category_id(category_id)}
          />
        )}
      </Show>
    </>
  );
}
