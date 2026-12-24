import { createSignal, Match, Show, Switch } from 'solid-js';
import { resolve_label, storage_operation_error } from '../../../kernel';
import { CATEGORY_LIST_CLASS_NAMES } from './category_list_constants';
import { categories_storage_error } from '../browser/categories_store';
import type { category_record } from '../core/category_record';
import { CATEGORY_MOVE_DIRECTIONS } from '../core/category_order_constants';
import type { category_move_direction } from '../core/category_order_constants';
import { CategoryNameInput } from './category_name_input';
import { LabelledButton } from '../../../kernel/view/labelled_button';
import type { category_row_reorder } from './category_row_reorder';
import { usable_category_name } from './usable_category_name';

type category_row_mode = 'viewing' | 'renaming' | 'confirming_delete';

export interface category_list_row_props {
  readonly record: category_record;
  readonly reorder: category_row_reorder;
  readonly on_rename_category: (category_id: string, new_name: string) => Promise<void>;
  readonly on_copy_category: (source_category_id: string) => Promise<void>;
  readonly on_delete_category: (category_id: string) => Promise<void>;
}

/** One category of the list: it shows the name and switches between viewing, renaming, confirming a delete and (list-owned) reordering. */
export function CategoryListRow(props: category_list_row_props) {
  const [row_mode, set_row_mode] = createSignal<category_row_mode>('viewing');
  const [draft_name, set_draft_name] = createSignal('');
  const [delete_was_refused, set_delete_was_refused] = createSignal(false);

  function start_renaming(): void {
    set_draft_name(props.record.name);
    set_delete_was_refused(false);
    set_row_mode('renaming');
  }

  function start_confirming_delete(): void {
    set_delete_was_refused(false);
    set_row_mode('confirming_delete');
  }

  function return_to_viewing(): void {
    set_row_mode('viewing');
  }

  function press_to_move(direction: category_move_direction): () => void {
    return () => {
      void props.reorder.on_move(direction);
    };
  }

  async function save_renamed_category(): Promise<void> {
    const usable_name = usable_category_name(draft_name());
    if (usable_name === undefined) {
      return;
    }
    await props.on_rename_category(props.record.category_id, usable_name);
    set_row_mode('viewing');
  }

  async function confirm_deleting_category(): Promise<void> {
    try {
      await props.on_delete_category(props.record.category_id);
    } catch (delete_error) {
      if (!(delete_error instanceof storage_operation_error && delete_error.cause instanceof categories_storage_error)) {
        throw delete_error;
      }
      set_delete_was_refused(true);
      set_row_mode('viewing');
    }
  }

  return (
    <li class={CATEGORY_LIST_CLASS_NAMES.list_item}>
      <Switch>
        <Match when={props.reorder.is_active}>
          <span class={CATEGORY_LIST_CLASS_NAMES.list_item_name}>{props.record.name}</span>
          <LabelledButton
            label="move_category_up"
            is_disabled={!props.reorder.can_move_earlier}
            on_press={press_to_move(CATEGORY_MOVE_DIRECTIONS.earlier)}
          />
          <LabelledButton label="move_category_down" is_disabled={!props.reorder.can_move_later} on_press={press_to_move(CATEGORY_MOVE_DIRECTIONS.later)} />
          <LabelledButton label="finish_reordering" on_press={props.reorder.on_finish} />
        </Match>
        <Match when={row_mode() === 'renaming'}>
          <CategoryNameInput
            value={draft_name()}
            on_value_change={(typed_name) => {
              set_draft_name(typed_name);
            }}
          />
          <LabelledButton
            label="save_entry"
            on_press={() => {
              void save_renamed_category();
            }}
          />
          <LabelledButton label="cancel_action" on_press={return_to_viewing} />
        </Match>
        <Match when={row_mode() === 'confirming_delete'}>
          <span class={CATEGORY_LIST_CLASS_NAMES.list_item_name}>{props.record.name}</span>
          <LabelledButton
            label="confirm_action"
            on_press={() => {
              void confirm_deleting_category();
            }}
          />
          <LabelledButton label="cancel_action" on_press={return_to_viewing} />
        </Match>
        <Match when={row_mode() === 'viewing'}>
          <span class={CATEGORY_LIST_CLASS_NAMES.list_item_name}>{props.record.name}</span>
          <LabelledButton label="rename_category" on_press={start_renaming} />
          <LabelledButton label="reorder_categories" on_press={props.reorder.on_start} />
          <LabelledButton
            label="copy_category"
            on_press={() => {
              void props.on_copy_category(props.record.category_id);
            }}
          />
          <LabelledButton label="delete_category" on_press={start_confirming_delete} />
        </Match>
      </Switch>
      <Show when={delete_was_refused()}>
        <p role="alert">{resolve_label('last_category_cannot_be_deleted')}</p>
      </Show>
    </li>
  );
}
