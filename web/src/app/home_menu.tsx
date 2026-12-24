import type { JSX } from '@solidjs/web';
import { createSignal, For, Show } from 'solid-js';
import type { label_key } from '../kernel';
import { LabelledButton } from '../kernel/view/labelled_button';
import { ModalDialog } from '../kernel/view/modal_dialog';
import { AiringMenuScreen } from './airing_menu_screen';
import { AffinitiesMenuScreen } from './affinities_menu_screen';
import { AlgorithmFilterMenuScreen } from './algorithm_filter_menu_screen';
import { CustomDislikesMenuScreen } from './custom_dislikes_menu_screen';
import { HOME_MENU_CLASS_NAME, HOME_SCREEN_DIALOG_CLASS_NAME } from './home_constants';
import type { menu_screen_props } from './home_types';
import { SettingsMenuScreen } from './settings_menu_screen';

interface menu_entry {
  readonly label: label_key;
  readonly render_screen: (surroundings: menu_screen_props) => JSX.Element;
}

const MENU_ENTRIES: readonly menu_entry[] = [
  {
    label: 'released_and_schedules_view',
    render_screen: (surroundings) => <Show when={surroundings.shown_home}>{(shown_home) => <AiringMenuScreen {...surroundings} shown_home={shown_home()} />}</Show>,
  },
  { label: 'affinities_view', render_screen: (surroundings) => <AffinitiesMenuScreen {...surroundings} /> },
  { label: 'algorithm_filter_view', render_screen: (surroundings) => <AlgorithmFilterMenuScreen {...surroundings} /> },
  { label: 'custom_dislikes', render_screen: (surroundings) => <CustomDislikesMenuScreen {...surroundings} /> },
  { label: 'settings', render_screen: (surroundings) => <SettingsMenuScreen {...surroundings} /> },
];

/** The buttons that open the other screens. A screen opens over the home list, so the list stays as it was. */
export function HomeMenu(props: menu_screen_props) {
  const [open_entry, set_open_entry] = createSignal<menu_entry | undefined>(undefined);
  return (
    <>
      <nav class={HOME_MENU_CLASS_NAME}>
        <For each={MENU_ENTRIES}>{(offered_entry) => <LabelledButton label={offered_entry.label} on_press={() => set_open_entry(offered_entry)} />}</For>
      </nav>
      <Show when={open_entry()}>
        {(shown_entry) => (
          <ModalDialog class_name={HOME_SCREEN_DIALOG_CLASS_NAME} on_close={() => set_open_entry(undefined)}>
            {shown_entry().render_screen(props)}
          </ModalDialog>
        )}
      </Show>
    </>
  );
}
