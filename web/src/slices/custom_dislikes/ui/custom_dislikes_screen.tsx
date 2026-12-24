import { For, Show } from 'solid-js';
import { resolve_label } from '../../../kernel';
import type { custom_dislike_field_name } from '../core/custom_dislike_fields';
import type { custom_dislike_record } from '../core/custom_dislike_record';
import { list_custom_dislike_groups } from '../core/custom_dislike_view';
import { CustomDislikeEditor } from './custom_dislike_editor';
import type { custom_dislike_editor_props } from './custom_dislike_editor';
import { CUSTOM_DISLIKES_SCREEN_CLASS_NAMES } from './custom_dislikes_screen_constants';
import './custom_dislikes_screen.scss';

export interface custom_dislikes_screen_props extends custom_dislike_editor_props {
  readonly dislikes: readonly custom_dislike_record[];
  readonly on_remove: (field_name: custom_dislike_field_name) => void;
}

/** The custom dislikes in their two strengths, each removable, and the editor that adds one. */
export function CustomDislikesScreen(props: custom_dislikes_screen_props) {
  return (
    <section class={CUSTOM_DISLIKES_SCREEN_CLASS_NAMES.screen}>
      <h2>{resolve_label('custom_dislikes')}</h2>
      <CustomDislikeEditor value_options={props.value_options} on_save={props.on_save} />
      <Show when={props.dislikes.length > 0} fallback={<p>{resolve_label('custom_dislikes_empty')}</p>}>
        <For each={list_custom_dislike_groups(props.dislikes)}>
          {(group) => (
            <div>
              <h3>{resolve_label(group.label)}</h3>
              <ul class={CUSTOM_DISLIKES_SCREEN_CLASS_NAMES.list}>
                <For each={group.entries}>
                  {(entry) => (
                    <li class={CUSTOM_DISLIKES_SCREEN_CLASS_NAMES.entry}>
                      <span class={CUSTOM_DISLIKES_SCREEN_CLASS_NAMES.field}>{resolve_label(entry.label)}</span>
                      <span class={CUSTOM_DISLIKES_SCREEN_CLASS_NAMES.condition}>{entry.condition_text}</span>
                      <button type="button" class={CUSTOM_DISLIKES_SCREEN_CLASS_NAMES.remove} onClick={() => props.on_remove(entry.field_name)}>
                        {resolve_label('remove_dislike')}
                      </button>
                    </li>
                  )}
                </For>
              </ul>
            </div>
          )}
        </For>
      </Show>
    </section>
  );
}
