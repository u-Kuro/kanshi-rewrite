import { createSignal, For, onSettled, Show } from 'solid-js';
import { FEATURE_LABEL_KEYS, MEDIA_TYPE, resolve_label, type label_key } from '../../../kernel';
import { LabelledButton } from '../../../kernel/view/labelled_button';
import { ToggleButton, ToggleButtonRow } from '../../../kernel/view/toggle_button';
import { USER_LIST_STATUSES, type user_list_entry_record } from '../../user_list';
import { drag_closes_drawer } from '../core/drawer_drag';
import { list_entry_draft_of, read_list_entry_draft, type list_entry_draft } from '../core/list_entry_draft';
import type { list_entry_change, save_list_entry_result } from '../core/save_list_entry';
import { SAVE_LIST_ENTRY_OUTCOME } from '../core/save_list_entry_constants';
import { LIST_ENTRY_CLASS_NAMES, LIST_STATUS_LABEL_KEYS, PROGRESS_LABEL_KEYS, SAVE_FAILURE_LABEL_KEYS, type listed_media_type } from './list_entry_constants';
import './list_entry.scss';

export interface list_entry_drawer_props {
  readonly media_id: number;
  readonly media_type: listed_media_type;
  readonly stored_entry: user_list_entry_record | null;
  readonly on_save: (change: list_entry_change) => Promise<save_list_entry_result>;
  readonly on_close: () => void;
}

interface number_field_props {
  readonly label: label_key;
  readonly typed_text: string;
  readonly on_type: (typed_text: string) => void;
}

function NumberField(props: number_field_props) {
  return (
    <label class={LIST_ENTRY_CLASS_NAMES.field}>
      {resolve_label(props.label)}
      <input inputmode="decimal" value={props.typed_text} onInput={(event) => props.on_type(event.currentTarget.value)} />
    </label>
  );
}

/**
 * The bottom drawer that edits one list entry. It is a native modal dialog, so Esc and Android back close it; the handle
 * can also be dragged down to close it.
 */
export function ListEntryDrawer(props: list_entry_drawer_props) {
  let dialog_element: HTMLDialogElement | undefined;
  let drag_start_position: number | null = null;
  // Only what the user changed is held: an untouched field follows a refresh behind the drawer, so saving never sends an older value back.
  const [user_edits, set_user_edits] = createSignal<Partial<list_entry_draft>>({});
  const draft = (): list_entry_draft => ({ ...list_entry_draft_of(props.stored_entry), ...user_edits() });
  const [dragged_distance, set_dragged_distance] = createSignal(0);
  const [failure_label, set_failure_label] = createSignal<label_key | null>(null);
  const [is_saving, set_is_saving] = createSignal(false);
  const draft_reading = () => read_list_entry_draft(props.media_id, props.stored_entry, draft());
  const change_draft = (changes: Partial<list_entry_draft>) => set_user_edits((previous_edits) => ({ ...previous_edits, ...changes }));
  const close_drawer = () => dialog_element?.close();
  onSettled(() => {
    dialog_element?.showModal();
  });

  async function save_draft(): Promise<void> {
    const { change } = draft_reading();
    if (change === null) {
      return;
    }
    set_is_saving(true);
    set_failure_label(null);
    try {
      const save_result = await props.on_save(change);
      if (save_result.outcome_kind === SAVE_LIST_ENTRY_OUTCOME.saved) {
        close_drawer();
      } else {
        set_failure_label(SAVE_FAILURE_LABEL_KEYS[save_result.outcome_kind]);
      }
    } finally {
      set_is_saving(false);
    }
  }

  function end_drag(released_position: number): void {
    if (drag_start_position === null || dialog_element === undefined) {
      return;
    }
    const final_distance = released_position - drag_start_position;
    drag_start_position = null;
    set_dragged_distance(0);
    if (drag_closes_drawer(final_distance, dialog_element.offsetHeight)) {
      close_drawer();
    }
  }

  return (
    <dialog
      ref={dialog_element}
      class={LIST_ENTRY_CLASS_NAMES.drawer}
      style={{ transform: `translateY(${dragged_distance()}px)` }}
      onClose={() => props.on_close()}
    >
      <div
        class={LIST_ENTRY_CLASS_NAMES.handle}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          drag_start_position = event.clientY;
        }}
        onPointerMove={(event) => {
          if (drag_start_position !== null) {
            set_dragged_distance(Math.max(0, event.clientY - drag_start_position));
          }
        }}
        onPointerUp={(event) => end_drag(event.clientY)}
        onPointerCancel={() => end_drag(drag_start_position ?? 0)}
      />
      <ToggleButtonRow>
        <For each={Object.values(USER_LIST_STATUSES)}>
          {(list_status) => (
            <ToggleButton
              label={LIST_STATUS_LABEL_KEYS[props.media_type][list_status]}
              is_pressed={draft().list_status === list_status}
              on_press={() => change_draft({ list_status })}
            />
          )}
        </For>
      </ToggleButtonRow>
      <NumberField label="score_field" typed_text={draft().score_text} on_type={(score_text) => change_draft({ score_text })} />
      <NumberField
        label={PROGRESS_LABEL_KEYS[props.media_type]}
        typed_text={draft().progress_text}
        on_type={(progress_text) => change_draft({ progress_text })}
      />
      <Show when={props.media_type === MEDIA_TYPE.manga}>
        <NumberField label={FEATURE_LABEL_KEYS.volumes} typed_text={draft().volumes_text} on_type={(volumes_text) => change_draft({ volumes_text })} />
      </Show>
      <Show when={draft_reading().is_invalid}>
        <p role="alert">{resolve_label('draft_invalid')}</p>
      </Show>
      <Show when={failure_label()}>{(shown_label) => <p role="alert">{resolve_label(shown_label())}</p>}</Show>
      <LabelledButton label="save_entry" is_disabled={draft_reading().change === null || is_saving()} on_press={() => void save_draft()} />
      <LabelledButton label="close_action" on_press={close_drawer} />
    </dialog>
  );
}
