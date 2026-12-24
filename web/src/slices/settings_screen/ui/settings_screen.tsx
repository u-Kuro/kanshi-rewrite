import { createEffect, createSignal, For } from 'solid-js';
import { resolve_label } from '../../../kernel';
import { ToggleButton, ToggleButtonRow } from '../../../kernel/view/toggle_button';
import { BackupControls } from '../../backup/ui';
import type { backup_controls_props } from '../../backup/ui';
import { UnhideEverythingControl } from '../../categories/ui';
import { apply_color_scheme, AUTO_UPDATE_ENTRY, COLOR_SCHEME_ENTRY, read_setting, save_setting } from '../../settings';
import type { color_scheme, settings_entry } from '../../settings';
import { COLOR_SCHEME_CHOICES, COLOR_SCHEME_LABEL_KEYS, SETTINGS_SCREEN_CLASS_NAMES } from './settings_screen_constants';
import './settings_screen.scss';

/** What Back Up Data and Restore Backup need; the other controls use the same database and first paint storage. */
export interface settings_screen_props extends Omit<backup_controls_props, 'on_restored'> {
  /** Told after a restore or Unhide Everything changed stored data, so that the owner reads again what it shows. */
  readonly on_data_changed?: () => void;
}

/** Settings (U9): color scheme, the auto update switch, backup and Unhide Everything. Every shown choice is read back from storage. */
export function SettingsScreen(props: settings_screen_props) {
  const [chosen_color_scheme, set_chosen_color_scheme] = createSignal<color_scheme>(COLOR_SCHEME_ENTRY.default_value);
  const [is_auto_update_on, set_auto_update_on] = createSignal<boolean>(AUTO_UPDATE_ENTRY.default_value);

  async function reload_settings(): Promise<void> {
    const stored_color_scheme = await read_setting(props.database, COLOR_SCHEME_ENTRY);
    apply_color_scheme(stored_color_scheme, document.documentElement);
    set_chosen_color_scheme(stored_color_scheme);
    set_auto_update_on(await read_setting(props.database, AUTO_UPDATE_ENTRY));
  }

  async function save_and_reload<stored_value>(entry: settings_entry<stored_value>, new_value: stored_value): Promise<void> {
    await save_setting({ database: props.database, entry, new_value, first_paint_storage: props.first_paint_storage });
    await reload_settings();
  }

  createEffect(
    () => props.database,
    () => {
      void reload_settings();
    },
  );

  return (
    <section class={SETTINGS_SCREEN_CLASS_NAMES.screen}>
      <h2>{resolve_label('settings')}</h2>
      <h3>{resolve_label('color_scheme_setting')}</h3>
      <ToggleButtonRow>
        <For each={COLOR_SCHEME_CHOICES}>
          {(offered_scheme) => (
            <ToggleButton
              label={COLOR_SCHEME_LABEL_KEYS[offered_scheme]}
              is_pressed={chosen_color_scheme() === offered_scheme}
              on_press={() => {
                void save_and_reload(COLOR_SCHEME_ENTRY, offered_scheme);
              }}
            />
          )}
        </For>
      </ToggleButtonRow>
      <ToggleButtonRow>
        <ToggleButton
          label="auto_update_setting"
          is_pressed={is_auto_update_on()}
          on_press={() => {
            void save_and_reload(AUTO_UPDATE_ENTRY, !is_auto_update_on());
          }}
        />
      </ToggleButtonRow>
      <BackupControls
        {...props}
        on_restored={() => {
          void reload_settings();
          props.on_data_changed?.();
        }}
      />
      <UnhideEverythingControl database={props.database} on_change={() => props.on_data_changed?.()} />
    </section>
  );
}
