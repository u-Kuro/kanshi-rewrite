import { create_browser_key_value_storage } from '../kernel';
import { SettingsScreen } from '../slices/settings_screen/ui';
import { choose_backup_lines, download_backup_lines } from './backup_file_access';
import type { menu_screen_props } from './home_types';
import { APP_RELEASE_IDENTITY } from './release_identity';

/** Settings with the file access of the web. */
export function SettingsMenuScreen(props: menu_screen_props) {
  return (
    <SettingsScreen
      database={props.database}
      first_paint_storage={create_browser_key_value_storage(window.localStorage)}
      release_identity={APP_RELEASE_IDENTITY}
      save_backup_lines={download_backup_lines}
      pick_backup_lines={choose_backup_lines}
      on_data_changed={props.on_change}
    />
  );
}
