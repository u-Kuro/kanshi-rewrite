import { AUTO_EXPORT_ENTRY } from './auto_export_entry';
import { AUTO_UPDATE_ENTRY } from './auto_update_entry';
import { COLOR_SCHEME_ENTRY } from './color_scheme_entry';
import type { settings_entry } from './settings_entry';

/** Every setting the app owns. A backup may carry these entry names only. */
export const KNOWN_SETTINGS_ENTRIES: readonly settings_entry<unknown>[] = [COLOR_SCHEME_ENTRY, AUTO_UPDATE_ENTRY, AUTO_EXPORT_ENTRY];
