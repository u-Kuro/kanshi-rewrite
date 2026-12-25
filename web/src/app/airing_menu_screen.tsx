import { Show } from 'solid-js';
import { MILLISECONDS_PER_SECOND } from '../kernel';
import { read_airing_rows } from '../slices/airing';
import { AiringScreen } from '../slices/airing/ui';
import { resolve_chosen_category } from './chosen_category';
import type { home_selection, menu_screen_props } from './home_types';
import { create_media_entry_sources } from './media_entry_sources';
import { create_stored_value } from './stored_value';

export interface airing_menu_screen_props extends menu_screen_props {
  readonly shown_home: home_selection;
}

/** The released and schedules views over the stored episodes, with the entry actions of the home list. */
export function AiringMenuScreen(props: airing_menu_screen_props) {
  const database = props.database;
  const [airing_rows, reload_airing_rows] = create_stored_value(() => read_airing_rows(database));
  // The stored rows show at once; an old window is fetched behind them (D20).
  void props.shown_home.refresh_airing_window().then(async (has_new_rows) => {
    if (has_new_rows) {
      await reload_airing_rows();
      props.on_change();
    }
  });
  const sources = create_media_entry_sources({
    database,
    read_data: () => props.shown_home.home_contents,
    save_list_change: (change, context) => props.shown_home.save_list_change(change, context),
    read_category: () => resolve_chosen_category(props.shown_home.home_contents.categories, props.shown_home.chosen_category_id),
    refresh_scheduler: props.shown_home.refresh_scheduler,
    on_change: () => props.on_change(),
  });
  return (
    <Show when={airing_rows()}>
      {(stored_rows) => (
        <AiringScreen
          rows={stored_rows()}
          now_seconds={Math.floor(props.shown_home.read_now().getTime() / MILLISECONDS_PER_SECOND)}
          find_details={sources.find_details}
          find_footer_facts={sources.find_footer_facts}
          on_hide={sources.on_hide}
          on_show={sources.on_show}
          on_save={sources.on_save}
          view_listener={sources.view_listener}
          trailer_services={props.shown_home.trailer_services}
        />
      )}
    </Show>
  );
}
