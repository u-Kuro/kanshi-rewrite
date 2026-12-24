import { flush } from 'solid-js';
import { beforeAll, describe, expect, it } from 'vitest';
import { resolve_label } from '../../../kernel';
import { install_dialog_stand_in } from '../../../kernel/view/dialog_test_support';
import { mount_view, press_labelled_button, query_labelled_button } from '../../../kernel/view/mounted_view_test_support';
import { IGNORE_SAVE, NO_FOOTER_FACTS, WAITING_TRAILERS } from '../../media_list/ui/media_details_body_test_support';
import { make_details, MEDIA_DETAILS_CLASS_NAMES, MEDIA_OPTIONS_CLASS_NAMES } from '../../media_list/ui/media_ui_test_support';
import { AiringScreen } from './airing_screen';
import { AIRING_SCREEN_CLASS_NAMES } from './airing_screen_constants';

const NOW_SECONDS = 1_800_000_000;
const HOUR_SECONDS = 3600;

function make_row(media_id: number, hours_from_now: number, moved_from_seconds: number | null = null) {
  const airing_at_seconds = NOW_SECONDS + hours_from_now * HOUR_SECONDS;
  return { schedule_id: media_id, media_id, episode: media_id, airing_at_seconds, fetched_at_ms: 0, moved_from_seconds };
}

const UNKNOWN_MEDIA_ID = 4;
const ROWS = [make_row(1, -2), make_row(2, -1), make_row(3, 1, NOW_SECONDS), make_row(UNKNOWN_MEDIA_ID, -1)];

function mount_airing_screen() {
  const view = mount_view(() => (
    <AiringScreen
      rows={ROWS}
      now_seconds={NOW_SECONDS}
      find_details={(media_id) =>
        media_id === UNKNOWN_MEDIA_ID ? undefined : make_details({ media_id, title: { romaji: `Title ${media_id}`, english: null, native: null } })
      }
      find_footer_facts={() => NO_FOOTER_FACTS}
      on_hide={() => undefined}
      on_show={() => undefined}
      on_save={IGNORE_SAVE}
      trailer_services={WAITING_TRAILERS}
      view_listener={{ entry_opened: () => undefined, item_entered_view: () => undefined, item_left_view: () => undefined, view_scrolled: () => undefined }}
    />
  ));
  function list_rows(): HTMLButtonElement[] {
    return Array.from(view.container_element.querySelectorAll<HTMLButtonElement>(`.${AIRING_SCREEN_CLASS_NAMES.row}`));
  }
  function long_press_first_row(): void {
    list_rows()[0]?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    flush();
  }
  return { ...view, list_rows, long_press_first_row };
}

describe('airing screen', () => {
  beforeAll(install_dialog_stand_in);

  it('lists the released episodes newest first and switches to the schedules', () => {
    const view = mount_airing_screen();
    expect(view.list_rows().map((row) => row.firstElementChild?.textContent)).toEqual(['Title 2', 'Title 1']);
    press_labelled_button(view.container_element, 'schedules_view');
    expect(view.list_rows()).toHaveLength(1);
    expect(view.list_rows()[0]?.textContent).toContain(`${resolve_label('airing_episode')} 3`);
    expect(view.list_rows()[0]?.textContent).toContain(resolve_label('airing_date_changed'));
    view.dispose();
  });

  it('opens the edit drawer for a press on a row', () => {
    const view = mount_airing_screen();
    view.list_rows()[0]?.click();
    flush();
    expect(query_labelled_button(view.container_element, 'save_entry')?.closest('dialog')?.open).toBe(true);
    view.dispose();
  });

  it('opens the options popup, not the drawer, for a long press on a row', () => {
    const view = mount_airing_screen();
    view.long_press_first_row();
    expect(view.container_element.querySelector<HTMLDialogElement>(`.${MEDIA_OPTIONS_CLASS_NAMES.popup}`)?.open).toBe(true);
    expect(query_labelled_button(view.container_element, 'save_entry')).toBeUndefined();
    view.dispose();
  });

  it('browses only the shown view for Information', () => {
    const view = mount_airing_screen();
    view.long_press_first_row();
    press_labelled_button(view.container_element, 'information');
    expect(view.container_element.querySelectorAll(`.${MEDIA_DETAILS_CLASS_NAMES.list_item}`)).toHaveLength(2);
    view.dispose();
  });
});
