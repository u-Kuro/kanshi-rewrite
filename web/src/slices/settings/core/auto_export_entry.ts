import { create_switch_entry } from './switch_entry';

/** Automatic export of the user data file. Off until the user turns it on. The run interval is not a setting. */
export const AUTO_EXPORT_ENTRY = create_switch_entry('auto_export', false);
