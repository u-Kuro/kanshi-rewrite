import { flush } from 'solid-js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { resolve_label } from '../../../kernel';
import { install_dialog_stand_in } from '../../../kernel/view/dialog_test_support';
import { press_labelled_button, query_labelled_button } from '../../../kernel/view/mounted_view_test_support';
import { ANILIST_PAGE_URL, mount_two_cards, SECOND_MEDIA_ID, SHOWN_TITLE } from './media_grid_with_details_test_support';

describe('media options popup', () => {
  beforeAll(install_dialog_stand_in);

  it('opens from the context menu of a card instead of the details, with its actions', () => {
    const view = mount_two_cards();
    view.open_second_card_options();
    expect(view.find_options_popup()?.open).toBe(true);
    expect(view.find_popup()).toBeNull();
    expect(view.find_options_popup()?.querySelector('a')?.getAttribute('href')).toBe(ANILIST_PAGE_URL);
    expect(view.find_options_popup()?.textContent).toContain(resolve_label('anilist_action'));
    view.dispose();
  });

  it('shows the shown list at that entry for Information and closes itself', () => {
    const scroll_spy = vi.spyOn(Element.prototype, 'scrollIntoView');
    const view = mount_two_cards();
    view.open_second_card_options();
    press_labelled_button(view.container_element, 'information');
    expect(view.find_options_popup()).toBeNull();
    expect(view.list_popup_entries()).toHaveLength(2);
    expect(scroll_spy.mock.contexts).toEqual([view.list_popup_entries()[1]]);
    scroll_spy.mockRestore();
    view.dispose();
  });

  it('copies the title and closes', async () => {
    const write_text = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: write_text } });
    const view = mount_two_cards();
    view.open_second_card_options();
    press_labelled_button(view.container_element, 'copy_title');
    await Promise.resolve();
    flush();
    expect(write_text).toHaveBeenCalledWith(SHOWN_TITLE);
    expect(view.find_options_popup()).toBeNull();
    view.dispose();
  });

  it('hides the entry and closes', () => {
    const view = mount_two_cards();
    view.open_second_card_options();
    press_labelled_button(view.container_element, 'hide_entry');
    expect(view.hidden_media_ids).toEqual([SECOND_MEDIA_ID]);
    expect(view.find_options_popup()).toBeNull();
    view.dispose();
  });

  it('opens the edit drawer for Edit My Entry and closes itself', () => {
    const view = mount_two_cards();
    view.open_second_card_options();
    press_labelled_button(view.container_element, 'edit_my_entry');
    expect(view.find_options_popup()).toBeNull();
    expect(query_labelled_button(view.container_element, 'save_entry')?.closest('dialog')?.open).toBe(true);
    view.dispose();
  });

  it('leaves Item Affinities out while there are no rankings', () => {
    const view = mount_two_cards();
    view.open_second_card_options();
    expect(query_labelled_button(view.container_element, 'item_affinities')).toBeUndefined();
    view.dispose();
  });
});
