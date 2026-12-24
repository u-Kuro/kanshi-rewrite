import { createSignal, Match, Show, Switch } from 'solid-js';
import type { label_key } from '../../../kernel';
import { LabelledButton } from '../../../kernel/view/labelled_button';
import { restore_hidden_snapshot } from '../browser/categories_store';
import type { hidden_snapshot } from '../browser/categories_store';
import { NO_HIDDEN_MEDIA } from '../core/categories_storage_constants';
import { UNHIDE_STEPS, type unhide_step } from './unhide_with_undo_control_constants';

export interface unhide_with_undo_control_props {
  readonly database: IDBDatabase;
  readonly label: label_key;
  readonly unhide: () => Promise<hidden_snapshot>;
  /** Told after each write, so that the owner reads again what it shows. */
  readonly on_change?: () => void;
}

const NOTHING_CLEARED: hidden_snapshot = [];

function has_cleared_media(cleared_snapshot: hidden_snapshot): boolean {
  return cleared_snapshot.some((cleared_list) => cleared_list.hidden_media_ids.length > NO_HIDDEN_MEDIA);
}

/** An unhide action of D39: asks Confirm first, then clears and keeps one Undo that puts the cleared lists back. Nothing is offered to undo when nothing was hidden. */
export function UnhideWithUndoControl(props: unhide_with_undo_control_props) {
  const [step, set_step] = createSignal<unhide_step>(UNHIDE_STEPS.idle);
  const [cleared_snapshot, set_cleared_snapshot] = createSignal<hidden_snapshot>(NOTHING_CLEARED);

  async function clear_hidden_lists(): Promise<void> {
    const newly_cleared_snapshot = await props.unhide();
    if (has_cleared_media(newly_cleared_snapshot)) {
      set_cleared_snapshot(newly_cleared_snapshot);
    }
    set_step(UNHIDE_STEPS.idle);
    props.on_change?.();
  }

  async function put_cleared_lists_back(): Promise<void> {
    await restore_hidden_snapshot(props.database, cleared_snapshot());
    set_cleared_snapshot(NOTHING_CLEARED);
    props.on_change?.();
  }

  return (
    <Switch>
      <Match when={step() === UNHIDE_STEPS.confirming}>
        <LabelledButton
          label="confirm_action"
          on_press={() => {
            void clear_hidden_lists();
          }}
        />
        <LabelledButton
          label="cancel_action"
          on_press={() => {
            set_step(UNHIDE_STEPS.idle);
          }}
        />
      </Match>
      <Match when={step() === UNHIDE_STEPS.idle}>
        <LabelledButton
          label={props.label}
          on_press={() => {
            set_step(UNHIDE_STEPS.confirming);
          }}
        />
        <Show when={has_cleared_media(cleared_snapshot())}>
          <LabelledButton
            label="undo_action"
            on_press={() => {
              void put_cleared_lists_back();
            }}
          />
        </Show>
      </Match>
    </Switch>
  );
}
