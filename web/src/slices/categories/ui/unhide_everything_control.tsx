import { unhide_everything } from '../browser/categories_store';
import { UnhideWithUndoControl } from './unhide_with_undo_control';

export interface unhide_everything_control_props {
  readonly database: IDBDatabase;
  /** Told after each write, so that the owner reads again what it shows. */
  readonly on_change?: () => void;
}

/** Unhide Everything for Settings (D39): every category hidden list, with Confirm and Undo. */
export function UnhideEverythingControl(props: unhide_everything_control_props) {
  return <UnhideWithUndoControl database={props.database} label="unhide_everything" unhide={() => unhide_everything(props.database)} on_change={() => props.on_change?.()} />;
}
