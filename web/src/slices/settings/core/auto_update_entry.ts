import { create_switch_entry } from './switch_entry';

/** Automatic update of the user list and catalog. On unless the user turns it off, as in the old app. The run interval is not a setting. */
export const AUTO_UPDATE_ENTRY = create_switch_entry('auto_update', true);
