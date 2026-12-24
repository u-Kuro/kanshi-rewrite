import { createSignal, For, Show } from 'solid-js';
import { FEATURE_LABEL_KEYS, MEDIA_TYPE, resolve_label, type label_key } from '../../../kernel';
import { LabelledButton } from '../../../kernel/view/labelled_button';
import type { user_list_entry_record } from '../../user_list';
import { LIST_ENTRY_CLASS_NAMES, LIST_STATUS_LABEL_KEYS, PROGRESS_LABEL_KEYS, type listed_media_type } from './list_entry_constants';
import { ListEntryDrawer, type list_entry_drawer_props } from './list_entry_drawer';

/** One "Field: value" text per shown field. A score of zero is AniList's "not scored". */
function describe_list_entry(media_type: listed_media_type, stored_entry: user_list_entry_record | null): readonly string[] {
  const missing_text = resolve_label('media_fact_missing');
  const count_text = (count: number | undefined) => (count === undefined ? missing_text : String(count));
  const shown_fields: [label_key, string][] = [
    ['status_field', stored_entry === null ? missing_text : resolve_label(LIST_STATUS_LABEL_KEYS[media_type][stored_entry.list_status])],
    ['score_field', stored_entry === null || stored_entry.score === 0 ? missing_text : String(stored_entry.score)],
    [PROGRESS_LABEL_KEYS[media_type], count_text(stored_entry?.progress)],
  ];
  if (media_type === MEDIA_TYPE.manga) {
    shown_fields.push([FEATURE_LABEL_KEYS.volumes, count_text(stored_entry?.progress_volumes)]);
  }
  return shown_fields.map(([field_label, value_text]) => `${resolve_label(field_label)}: ${value_text}`);
}

/** The shown status, score and progress texts and the edit button; each of them opens the drawer. */
export function ListEntrySummary(props: Omit<list_entry_drawer_props, 'on_close'>) {
  const [is_drawer_open, set_is_drawer_open] = createSignal(false);
  const open_drawer = () => set_is_drawer_open(true);
  return (
    <div class={LIST_ENTRY_CLASS_NAMES.summary}>
      <For each={describe_list_entry(props.media_type, props.stored_entry)}>
        {(field_text) => (
          <button type="button" onClick={open_drawer}>
            {field_text}
          </button>
        )}
      </For>
      <LabelledButton label="edit_entry" on_press={open_drawer} />
      <Show when={is_drawer_open()}>
        <ListEntryDrawer {...props} on_close={() => set_is_drawer_open(false)} />
      </Show>
    </div>
  );
}
