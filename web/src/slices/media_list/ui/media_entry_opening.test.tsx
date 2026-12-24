import { beforeAll, expect, test } from 'vitest';
import { install_dialog_stand_in } from '../../../kernel/view/dialog_test_support';
import { press_labelled_button } from '../../../kernel/view/mounted_view_test_support';
import { mount_two_cards, SECOND_MEDIA_ID } from './media_grid_with_details_test_support';

beforeAll(install_dialog_stand_in);

test.each([
  { case_label: 'a press that opens the details', open_entry: (view: ReturnType<typeof mount_two_cards>) => view.press_second_card(), opened_times: 1 },
  { case_label: 'a long press that opens the options', open_entry: (view: ReturnType<typeof mount_two_cards>) => view.open_second_card_options(), opened_times: 1 },
  {
    case_label: 'Information in the options',
    open_entry: (view: ReturnType<typeof mount_two_cards>) => {
      view.open_second_card_options();
      press_labelled_button(view.container_element, 'information');
    },
    opened_times: 2,
  },
])('each opening tells which entry was opened: $case_label', ({ open_entry, opened_times }) => {
  const view = mount_two_cards();
  try {
    open_entry(view);
    expect(view.opened_media_ids).toEqual(new Array(opened_times).fill(SECOND_MEDIA_ID));
  } finally {
    view.dispose();
  }
});
