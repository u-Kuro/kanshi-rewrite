import { createMemo, createSignal, For, Show } from 'solid-js';
import { resolve_label } from '../../../kernel';
import { LongPressButton } from '../../../kernel/view/long_press_button';
import { ToggleButton, ToggleButtonRow } from '../../../kernel/view/toggle_button';
import { create_presence_ref } from '../../../kernel/view/view_presence';
import { format_card_title, MediaEntryOverlays, type media_details_model, type media_entry_overlays_props } from '../../media_list';
import type { stored_airing_row } from '../core/airing_schedule_record';
import { AIRING_VIEWS, select_airing_view_rows, type airing_view } from '../core/airing_view';
import { AIRING_SCREEN_CLASS_NAMES, AIRING_VIEW_CHOICES, AIRING_VIEW_LABEL_KEYS } from './airing_screen_constants';
import { format_airing_time } from './airing_time_text';
import './airing_screen.scss';

export interface airing_screen_props extends Omit<media_entry_overlays_props, 'shown_media_ids' | 'children'> {
  readonly rows: readonly stored_airing_row[];
  readonly now_seconds: number;
}

interface airing_list_item {
  readonly row: stored_airing_row;
  readonly details: media_details_model;
}

/**
 * The released and schedules views (U14): a press edits the entry, a long press opens the options of the home grid, and
 * Information browses the entries of the shown view.
 */
export function AiringScreen(props: airing_screen_props) {
  const [shown_view, set_shown_view] = createSignal<airing_view>(AIRING_VIEWS.released);
  // An episode of a media the library does not hold has nothing to show or to open.
  const shown_items = createMemo((): airing_list_item[] =>
    select_airing_view_rows(props.rows, shown_view(), props.now_seconds).flatMap((row) => {
      const details = props.find_details(row.media_id);
      return details === undefined ? [] : [{ row, details }];
    }),
  );
  const shown_media_ids = () => [...new Set(shown_items().map((item) => item.row.media_id))];

  return (
    <section class={AIRING_SCREEN_CLASS_NAMES.screen}>
      <ToggleButtonRow>
        <For each={AIRING_VIEW_CHOICES}>
          {(offered_view) => (
            <ToggleButton
              label={AIRING_VIEW_LABEL_KEYS[offered_view]}
              is_pressed={shown_view() === offered_view}
              on_press={() => set_shown_view(offered_view)}
            />
          )}
        </For>
      </ToggleButtonRow>
      <MediaEntryOverlays {...props} shown_media_ids={shown_media_ids()}>
        {(actions) => (
          <Show when={shown_items().length > 0} fallback={<p>{resolve_label('airing_empty')}</p>}>
            <ul class={AIRING_SCREEN_CLASS_NAMES.rows}>
              <For each={shown_items()}>
                {(item) => {
                  const presence_ref = create_presence_ref(() => item.row.media_id);
                  return (
                  <li ref={presence_ref}>
                    <LongPressButton
                      class_name={AIRING_SCREEN_CLASS_NAMES.row}
                      on_press={() => actions.open_edit_drawer(item.row.media_id)}
                      on_long_press={() => actions.open_options(item.row.media_id)}
                    >
                      <span class={AIRING_SCREEN_CLASS_NAMES.title}>{format_card_title(item.details)}</span>
                      <span>{`${resolve_label('airing_episode')} ${item.row.episode}`}</span>
                      <span>{format_airing_time(item.row.airing_at_seconds)}</span>
                      <Show when={item.row.moved_from_seconds !== null}>
                        <span>{resolve_label('airing_date_changed')}</span>
                      </Show>
                    </LongPressButton>
                  </li>
                  );
                }}
              </For>
            </ul>
          </Show>
        )}
      </MediaEntryOverlays>
    </section>
  );
}
