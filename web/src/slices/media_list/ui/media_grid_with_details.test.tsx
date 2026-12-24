import { flush } from 'solid-js';
import { beforeAll, describe, expect, it } from 'vitest';
import { install_dialog_stand_in } from '../../../kernel/view/dialog_test_support';
import { mount_view, press_labelled_button } from '../../../kernel/view/mounted_view_test_support';
import { MEDIA_DETAILS_CLASS_NAMES } from './media_details_constants';
import { MEDIA_GRID_CLASS_NAMES } from './media_grid_constants';
import { IGNORE_SAVE, NO_FOOTER_FACTS, WAITING_TRAILERS } from './media_details_body_test_support';
import { MediaGridWithDetails } from './media_grid_with_details';
import { make_card, make_details, IGNORE_VIEW_REPORTS } from './media_ui_test_support';

const FIRST_MEDIA_ID = 11;
const SECOND_MEDIA_ID = 12;

function mount_two_cards() {
  const view = mount_view(() => (
    <MediaGridWithDetails
      cards={[make_card({ media_id: FIRST_MEDIA_ID }), make_card({ media_id: SECOND_MEDIA_ID })]}
      find_details={(media_id) => make_details({ media_id })}
      on_hide={() => undefined}
      on_show={() => undefined}
      find_footer_facts={() => NO_FOOTER_FACTS}
      on_save={IGNORE_SAVE}
      trailer_services={WAITING_TRAILERS}
      view_listener={IGNORE_VIEW_REPORTS}
    />
  ));
  const grid_element = view.container_element.querySelector(`.${MEDIA_GRID_CLASS_NAMES.grid}`);
  function press_second_card(): void {
    view.container_element.querySelectorAll<HTMLButtonElement>(`.${MEDIA_GRID_CLASS_NAMES.card_open}`)[1]?.click();
    flush();
  }
  function find_popup(): HTMLDialogElement | null {
    return view.container_element.querySelector<HTMLDialogElement>(`.${MEDIA_DETAILS_CLASS_NAMES.overlay}`);
  }
  function is_same_grid_mounted(): boolean {
    return grid_element !== null && view.container_element.contains(grid_element);
  }
  return { ...view, press_second_card, find_popup, is_same_grid_mounted };
}

describe('media grid with details', () => {
  beforeAll(install_dialog_stand_in);

  it('opens the popup from a card as a modal dialog and keeps the grid mounted', () => {
    const view = mount_two_cards();
    expect(view.find_popup()).toBeNull();
    view.press_second_card();
    expect(view.find_popup()?.open).toBe(true);
    expect(view.is_same_grid_mounted()).toBe(true);
    view.dispose();
  });

  it('removes the popup on a close request and opens it again from the card', () => {
    const view = mount_two_cards();
    view.press_second_card();
    view.find_popup()?.close();
    flush();
    expect(view.find_popup()).toBeNull();
    expect(view.is_same_grid_mounted()).toBe(true);
    view.press_second_card();
    expect(view.find_popup()?.open).toBe(true);
    view.dispose();
  });

  it('removes the popup with its Close button', () => {
    const view = mount_two_cards();
    view.press_second_card();
    press_labelled_button(view.container_element, 'close_action');
    expect(view.find_popup()).toBeNull();
    view.dispose();
  });
});
