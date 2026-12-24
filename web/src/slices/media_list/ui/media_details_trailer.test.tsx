import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { install_dialog_stand_in } from '../../../kernel/view/dialog_test_support';
import { mount_view } from '../../../kernel/view/mounted_view_test_support';
import { create_stand_in_trailer_services, install_visibility_stand_in } from '../../trailers/ui/trailer_view_test_support';
import { MediaDetailsOverlay } from './media_details_overlay';
import { IGNORE_MEDIA_ID, IGNORE_SAVE, NO_FOOTER_FACTS } from './media_details_body_test_support';
import { make_details, MEDIA_DETAILS_CLASS_NAMES } from './media_ui_test_support';
import { make_details_record } from '../core/media_filter_subject_test_support';

const TRAILER_MEDIA_ID = 31;

beforeAll(install_dialog_stand_in);
afterEach(() => {
  vi.unstubAllGlobals();
});

it('plays a youtube trailer in the details popup, in place of the cover', async () => {
  const scroll_trailers = install_visibility_stand_in();
  const trailer = { trailer_id: 'popup-video', site: 'youtube', thumbnail: null } as const;
  const view = mount_view(() => (
    <MediaDetailsOverlay
      media_ids={[TRAILER_MEDIA_ID]}
      start_media_id={TRAILER_MEDIA_ID}
      find_details={(media_id) => make_details({ media_id }, [], make_details_record(media_id, { trailer }))}
      find_footer_facts={() => NO_FOOTER_FACTS}
      on_hide={IGNORE_MEDIA_ID}
      on_show={IGNORE_MEDIA_ID}
      on_save={IGNORE_SAVE}
      on_close={IGNORE_MEDIA_ID}
      trailer_services={create_stand_in_trailer_services()}
    />
  ));
  await scroll_trailers(true);
  expect(view.container_element.querySelector('iframe')).not.toBeNull();
  expect(view.container_element.querySelector(`.${MEDIA_DETAILS_CLASS_NAMES.cover}`)).toBeNull();
  view.dispose();
});
