import type { JSX } from '@solidjs/web';
import { createSignal, onCleanup, Show, untrack } from 'solid-js';
import { create_view_presence, VIEW_PRESENCE_CONTEXT, type view_presence_listener } from '../../../kernel/view/view_presence';
import { ListEntryDrawer } from '../../list_editing/ui';
import { read_listed_media_type, type media_details_model } from '../core/media_details_model';
import type { media_details_body_props } from './media_details_body';
import type { media_footer_facts } from './media_details_footer';
import { MediaDetailsOverlay } from './media_details_overlay';
import { MediaOptionsPopup } from './media_options_popup';

export interface media_entry_actions {
  readonly open_details: (media_id: number) => void;
  readonly open_options: (media_id: number) => void;
  readonly open_edit_drawer: (media_id: number) => void;
}

/** What the user looks at, so that the data of those entries can be refreshed quietly. */
export interface entry_view_listener extends view_presence_listener {
  readonly entry_opened: (media_id: number) => void;
}

export interface media_entry_overlays_props extends Pick<media_details_body_props, 'on_hide' | 'on_show' | 'on_save' | 'trailer_services'> {
  /** The list as it is shown now, which the details popup browses. */
  readonly shown_media_ids: readonly number[];
  readonly find_footer_facts: (media_id: number) => media_footer_facts;
  /** Looks an entry up in the whole library, so the popup keeps it when it leaves the shown list. */
  readonly find_details: (media_id: number) => media_details_model | undefined;
  /** Stays the same for the life of the list. */
  readonly view_listener: entry_view_listener;
  readonly children: (actions: media_entry_actions) => JSX.Element;
}

interface opened_details {
  readonly media_ids: readonly number[];
  readonly start_media_id: number;
}

/**
 * A list of entries with what opens over it: the details popup, the options popup and the edit drawer. The list stays
 * mounted, so it keeps its scroll place.
 */
export function MediaEntryOverlays(props: media_entry_overlays_props) {
  const [opened_details, set_opened_details] = createSignal<opened_details | undefined>(undefined);
  const [options_media_id, set_options_media_id] = createSignal<number | undefined>(undefined);
  const [editing_media_id, set_editing_media_id] = createSignal<number | undefined>(undefined);

  const presence = create_view_presence(untrack(() => props.view_listener));
  onCleanup(presence.stop);

  function find_details_of(media_id: number | undefined): media_details_model | undefined {
    return media_id === undefined ? undefined : props.find_details(media_id);
  }
  function open_details(start_media_id: number): void {
    set_opened_details({ media_ids: props.shown_media_ids, start_media_id });
    set_options_media_id(undefined);
    props.view_listener.entry_opened(start_media_id);
  }
  function open_edit_drawer(media_id: number): void {
    set_editing_media_id(media_id);
    set_options_media_id(undefined);
    props.view_listener.entry_opened(media_id);
  }
  function open_options(media_id: number): void {
    set_options_media_id(media_id);
    props.view_listener.entry_opened(media_id);
  }

  return (
    <VIEW_PRESENCE_CONTEXT value={presence}>
      {props.children({ open_details, open_options, open_edit_drawer })}
      <Show when={opened_details()}>
        {(shown_details) => (
          <MediaDetailsOverlay
            media_ids={shown_details().media_ids}
            start_media_id={shown_details().start_media_id}
            find_details={props.find_details}
            find_footer_facts={props.find_footer_facts}
            on_hide={props.on_hide}
            on_show={props.on_show}
            on_save={props.on_save}
            on_close={() => set_opened_details(undefined)}
            trailer_services={props.trailer_services}
          />
        )}
      </Show>
      <Show when={find_details_of(options_media_id())}>
        {(details) => (
          <MediaOptionsPopup
            details={details()}
            footer_facts={props.find_footer_facts(details().media_id)}
            on_information={() => open_details(details().media_id)}
            on_edit={() => open_edit_drawer(details().media_id)}
            on_hide={props.on_hide}
            on_show={props.on_show}
            on_close={() => set_options_media_id(undefined)}
          />
        )}
      </Show>
      <Show when={find_details_of(editing_media_id())}>
        {(details) => (
          <ListEntryDrawer
            media_id={details().media_id}
            media_type={read_listed_media_type(details())}
            stored_entry={props.find_footer_facts(details().media_id).stored_entry}
            on_save={props.on_save}
            on_close={() => set_editing_media_id(undefined)}
          />
        )}
      </Show>
    </VIEW_PRESENCE_CONTEXT>
  );
}
