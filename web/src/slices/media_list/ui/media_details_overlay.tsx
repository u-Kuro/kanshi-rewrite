import { For, Show } from 'solid-js';
import { ModalDialog } from '../../../kernel/view/modal_dialog';
import { create_presence_ref } from '../../../kernel/view/view_presence';
import type { media_details_model } from '../core/media_details_model';
import { MediaDetailsBody, type media_details_body_props } from './media_details_body';
import { MEDIA_DETAILS_CLASS_NAMES } from './media_details_constants';
import type { media_footer_facts } from './media_details_footer';

export interface media_details_overlay_props extends Pick<media_details_body_props, 'on_hide' | 'on_show' | 'on_save' | 'trailer_services'> {
  /** The shown list as it was when the popup opened, so hiding an entry never makes the popup jump. */
  readonly media_ids: readonly number[];
  readonly start_media_id: number;
  readonly find_details: (media_id: number) => media_details_model | undefined;
  readonly find_footer_facts: (media_id: number) => media_footer_facts;
  readonly on_close: () => void;
}

/** The details popup over the grid: the entries of the shown list one under another, opened at the chosen one (U14). */
export function MediaDetailsOverlay(props: media_details_overlay_props) {
  let start_element: HTMLElement | undefined;
  return (
    <ModalDialog class_name={MEDIA_DETAILS_CLASS_NAMES.overlay} on_close={() => props.on_close()} on_opened={() => start_element?.scrollIntoView()}>
      <For each={props.media_ids}>
        {(media_id) => {
          const presence_ref = create_presence_ref(() => media_id);
          return (
          <div
            class={MEDIA_DETAILS_CLASS_NAMES.list_item}
            ref={(item_element) => {
              presence_ref(item_element);
              if (media_id === props.start_media_id) {
                start_element = item_element;
              }
            }}
          >
            <Show when={props.find_details(media_id)}>
              {(details) => (
                <MediaDetailsBody
                  details={details()}
                  footer_facts={props.find_footer_facts(media_id)}
                  on_hide={props.on_hide}
                  on_show={props.on_show}
                  on_save={props.on_save}
                  trailer_services={props.trailer_services}
                />
              )}
            </Show>
          </div>
          );
        }}
      </For>
    </ModalDialog>
  );
}
