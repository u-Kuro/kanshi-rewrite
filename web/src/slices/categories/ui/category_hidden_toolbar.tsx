import { createSignal, For, Show } from 'solid-js';
import {
  HIDDEN_MEDIA_MODE_HIDE_HIDDEN,
  HIDDEN_MEDIA_MODE_SHOW_ALL,
  HIDDEN_MEDIA_MODE_SHOW_ONLY_HIDDEN,
  HIDDEN_MEDIA_MODES,
  type hidden_media_mode,
  type label_key,
} from '../../../kernel';
import { LabelledButton } from '../../../kernel/view/labelled_button';
import { set_category_hidden_media_mode, show_media_in_category, unhide_all_in_category } from '../browser/categories_store';
import type { category_record } from '../core/category_record';
import { UnhideWithUndoControl } from './unhide_with_undo_control';

const LABEL_BY_HIDDEN_MODE: Readonly<Record<hidden_media_mode, label_key>> = {
  [HIDDEN_MEDIA_MODE_HIDE_HIDDEN]: 'hidden_filter_hide_hidden',
  [HIDDEN_MEDIA_MODE_SHOW_ONLY_HIDDEN]: 'hidden_filter_show_only_hidden',
  [HIDDEN_MEDIA_MODE_SHOW_ALL]: 'hidden_filter_show_all',
};

export interface category_hidden_toolbar_props {
  readonly database: IDBDatabase;
  /** The chosen category as last read. The owner mounts one toolbar per category, so the Undo of one never shows on another. */
  readonly record: category_record;
  readonly find_title: (media_id: number) => string | undefined;
  /** Told after each write, so that the owner reads the category again. */
  readonly on_change: () => void;
}

/** The hidden-entry controls of one category (D39): the three modes, Unhide All and the Hidden List that shows entries one by one. */
export function CategoryHiddenToolbar(props: category_hidden_toolbar_props) {
  const [is_list_open, set_is_list_open] = createSignal(false);

  async function report_after(category_write: Promise<category_record>): Promise<void> {
    await category_write;
    props.on_change();
  }

  return (
    <div>
      <For each={HIDDEN_MEDIA_MODES}>
        {(offered_mode) => (
          <LabelledButton
            label={LABEL_BY_HIDDEN_MODE[offered_mode]}
            is_pressed={props.record.hidden_media_mode === offered_mode}
            on_press={() => {
              void report_after(set_category_hidden_media_mode(props.database, props.record.category_id, offered_mode));
            }}
          />
        )}
      </For>
      <UnhideWithUndoControl
        database={props.database}
        label="unhide_all_in_category"
        unhide={() => unhide_all_in_category(props.database, props.record.category_id)}
        on_change={() => {
          props.on_change();
        }}
      />
      <LabelledButton
        label="hidden_list_view"
        is_pressed={is_list_open()}
        on_press={() => {
          set_is_list_open((was_open) => !was_open);
        }}
      />
      <Show when={is_list_open()}>
        <ul>
          <For each={props.record.hidden_media_ids}>
            {(hidden_media_id) => (
              <li>
                <span>{props.find_title(hidden_media_id) ?? hidden_media_id}</span>
                <LabelledButton
                  label="show_entry"
                  on_press={() => {
                    void report_after(show_media_in_category(props.database, props.record.category_id, hidden_media_id));
                  }}
                />
              </li>
            )}
          </For>
        </ul>
      </Show>
    </div>
  );
}
