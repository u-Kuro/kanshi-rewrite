import { flush } from 'solid-js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { resolve_label } from '../../../kernel';
import { install_dialog_stand_in } from '../../../kernel/view/dialog_test_support';
import { mount_view, press_labelled_button, query_labelled_button } from '../../../kernel/view/mounted_view_test_support';
import { MediaDetailsBody } from './media_details_body';
import { IGNORE_SAVE, NO_FOOTER_FACTS, WAITING_TRAILERS } from './media_details_body_test_support';
import { MEDIA_DETAILS_CLASS_NAMES } from './media_details_constants';
import type { media_footer_facts } from './media_details_footer';
import { make_details } from './media_ui_test_support';

const EDITED_MEDIA_ID = 21;
const TRAILER_SEARCH_URL = 'https://www.youtube.com/results?search_query=footer';
const EMPTY_AFFINITIES = { rankings: [], load_title_facts: () => Promise.resolve({ item_names: new Map<string, readonly string[]>() }) };

function mount_footer(footer_facts: Partial<media_footer_facts> = {}) {
  return mount_view(() => (
    <MediaDetailsBody
      details={make_details({ media_id: EDITED_MEDIA_ID })}
      footer_facts={{ ...NO_FOOTER_FACTS, ...footer_facts }}
      on_hide={() => undefined}
      on_show={() => undefined}
      on_save={IGNORE_SAVE}
      trailer_services={WAITING_TRAILERS}
    />
  ));
}

function list_link_texts(container_element: HTMLElement): (string | null)[] {
  return Array.from(container_element.querySelectorAll(`.${MEDIA_DETAILS_CLASS_NAMES.footer_link}`), (link_element) => link_element.textContent);
}

describe('media details footer', () => {
  beforeAll(install_dialog_stand_in);

  it('links to YouTube only when there is an address', () => {
    const with_address = mount_footer({ youtube_url: TRAILER_SEARCH_URL });
    const without_address = mount_footer();
    expect(list_link_texts(with_address.container_element)).toEqual([resolve_label('youtube_action'), resolve_label('anilist_action')]);
    expect(with_address.container_element.querySelector('a')?.getAttribute('href')).toBe(TRAILER_SEARCH_URL);
    expect(list_link_texts(without_address.container_element)).toEqual([resolve_label('anilist_action')]);
    with_address.dispose();
    without_address.dispose();
  });

  it('opens the item drawer from the edit action', () => {
    const view = mount_footer();
    expect(view.container_element.querySelector('dialog')).toBeNull();
    press_labelled_button(view.container_element, 'edit_entry');
    expect(view.container_element.querySelector('dialog')?.open).toBe(true);
    view.dispose();
  });

  it('shows and hides the item affinities from their action', async () => {
    const view = mount_footer({ affinities: EMPTY_AFFINITIES });
    const read_heading = () => view.container_element.querySelector('section h2')?.textContent;
    press_labelled_button(view.container_element, 'item_affinities');
    await vi.waitFor(() => expect(read_heading()).toBe(resolve_label('item_affinities')));
    press_labelled_button(view.container_element, 'item_affinities');
    flush();
    expect(read_heading()).toBeUndefined();
    view.dispose();
  });

  it('offers no affinities action before there are rankings', () => {
    const view = mount_footer();
    expect(query_labelled_button(view.container_element, 'item_affinities')).toBeUndefined();
    view.dispose();
  });
});
