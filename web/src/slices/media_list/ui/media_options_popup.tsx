import { Show } from 'solid-js';
import { resolve_label } from '../../../kernel';
import { LabelledButton } from '../../../kernel/view/labelled_button';
import { ModalDialog } from '../../../kernel/view/modal_dialog';
import type { media_details_model } from '../core/media_details_model';
import { format_card_title } from './media_card_text';
import { MEDIA_DETAILS_CLASS_NAMES, MEDIA_OPTIONS_CLASS_NAMES } from './media_details_constants';
import { ExternalLink } from '../../../kernel/view/external_link';
import type { media_footer_facts } from './media_details_footer';
import { MediaHideOrShowButton } from './media_hide_or_show_button';
import { MediaItemAffinities } from './media_item_affinities';
import './media_options_popup.scss';

export interface media_options_popup_props {
  readonly details: media_details_model;
  readonly footer_facts: media_footer_facts;
  readonly on_information: () => void;
  readonly on_edit: () => void;
  readonly on_hide: (media_id: number) => void;
  readonly on_show: (media_id: number) => void;
  readonly on_close: () => void;
}

/** The popup of a long pressed card (U6): the actions on one entry without opening its details first. */
export function MediaOptionsPopup(props: media_options_popup_props) {
  function copy_title(shown_title: string): void {
    navigator.clipboard.writeText(shown_title).then(
      () => props.on_close(),
      // The popup stays open, which shows that nothing was copied.
      () => undefined,
    );
  }
  return (
    <ModalDialog class_name={MEDIA_OPTIONS_CLASS_NAMES.popup} on_close={() => props.on_close()}>
      <h2 class={MEDIA_DETAILS_CLASS_NAMES.title}>{format_card_title(props.details)}</h2>
      <div class={MEDIA_OPTIONS_CLASS_NAMES.actions}>
        <LabelledButton label="information" on_press={() => props.on_information()} />
        <ExternalLink link_url={props.details.anilist_page_url} link_text={resolve_label('anilist_action')} class_name={MEDIA_DETAILS_CLASS_NAMES.footer_link} />
        <ExternalLink link_url={props.footer_facts.youtube_url} link_text={resolve_label('youtube_action')} class_name={MEDIA_DETAILS_CLASS_NAMES.footer_link} />
        <Show when={props.details.shown_title}>
          {(shown_title) => <LabelledButton label="copy_title" on_press={() => copy_title(shown_title())} />}
        </Show>
        <MediaHideOrShowButton
          details={props.details}
          class_name={MEDIA_DETAILS_CLASS_NAMES.footer_action}
          on_hide={props.on_hide}
          on_show={props.on_show}
          on_done={() => props.on_close()}
        />
        <LabelledButton label="edit_my_entry" on_press={() => props.on_edit()} />
        <MediaItemAffinities affinities={props.footer_facts.affinities} />
      </div>
    </ModalDialog>
  );
}
