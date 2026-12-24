import { flush } from 'solid-js';
import { mount_view } from '../../../kernel/view/mounted_view_test_support';
import { MEDIA_DETAILS_CLASS_NAMES, MEDIA_OPTIONS_CLASS_NAMES } from './media_details_constants';
import { MEDIA_GRID_CLASS_NAMES } from './media_grid_constants';
import { IGNORE_SAVE, NO_FOOTER_FACTS, WAITING_TRAILERS } from './media_details_body_test_support';
import { MediaGridWithDetails } from './media_grid_with_details';
import { IGNORE_VIEW_REPORTS, make_card, make_details } from './media_ui_test_support';

export const FIRST_MEDIA_ID = 11;
export const SECOND_MEDIA_ID = 12;
export const SHOWN_TITLE = 'Shown title';
export const ANILIST_PAGE_URL = 'https://anilist.co/anime/12';

export function mount_two_cards() {
  const hidden_media_ids: number[] = [];
  const opened_media_ids: number[] = [];
  const view = mount_view(() => (
    <MediaGridWithDetails
      cards={[make_card({ media_id: FIRST_MEDIA_ID }), make_card({ media_id: SECOND_MEDIA_ID })]}
      find_details={(media_id) => make_details({ media_id, title: { romaji: SHOWN_TITLE, english: null, native: null } })}
      on_hide={(media_id) => hidden_media_ids.push(media_id)}
      on_show={() => undefined}
      find_footer_facts={() => NO_FOOTER_FACTS}
      on_save={IGNORE_SAVE}
      trailer_services={WAITING_TRAILERS}
      view_listener={{ ...IGNORE_VIEW_REPORTS, entry_opened: (media_id) => opened_media_ids.push(media_id) }}
    />
  ));
  const grid_element = view.container_element.querySelector(`.${MEDIA_GRID_CLASS_NAMES.grid}`);
  function find_second_card(): HTMLButtonElement | undefined {
    return view.container_element.querySelectorAll<HTMLButtonElement>(`.${MEDIA_GRID_CLASS_NAMES.card_open}`)[1];
  }
  function press_second_card(): void {
    find_second_card()?.click();
    flush();
  }
  function open_second_card_options(): void {
    find_second_card()?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    flush();
  }
  function find_popup(): HTMLDialogElement | null {
    return view.container_element.querySelector<HTMLDialogElement>(`.${MEDIA_DETAILS_CLASS_NAMES.overlay}`);
  }
  function find_options_popup(): HTMLDialogElement | null {
    return view.container_element.querySelector<HTMLDialogElement>(`.${MEDIA_OPTIONS_CLASS_NAMES.popup}`);
  }
  function list_popup_entries(): Element[] {
    return Array.from(view.container_element.querySelectorAll(`.${MEDIA_DETAILS_CLASS_NAMES.list_item}`));
  }
  function is_same_grid_mounted(): boolean {
    return grid_element !== null && view.container_element.contains(grid_element);
  }
  return { ...view, hidden_media_ids, opened_media_ids, press_second_card, open_second_card_options, find_popup, find_options_popup, list_popup_entries, is_same_grid_mounted };
}
