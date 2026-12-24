import type { entry_view_listener } from './media_entry_overlays';
import type { media_entry_details_record, media_entry_record } from '../../catalog';
import { create_media_card_model } from '../core/media_card_model';
import { create_media_details_model, type media_details_model } from '../core/media_details_model';
import type { media_card_model } from '../core/media_card_model';
import { HIDDEN_MEDIA_MODE_HIDE_HIDDEN } from '../core/media_filter_constants';
import { create_hidden_media_view } from '../core/media_filter_hidden';
import { make_subject } from '../core/media_filter_subject_test_support';

/** A card model read from a stored-entry fixture, hidden when its id is in the hidden list of the chosen category. */
export function make_card(entry_overrides: Partial<media_entry_record>, hidden_media_ids: readonly number[] = []): media_card_model {
  return create_media_card_model(make_subject(entry_overrides), create_hidden_media_view(HIDDEN_MEDIA_MODE_HIDE_HIDDEN, hidden_media_ids));
}

/** The popup model of a stored-entry fixture, hidden when its id is in the hidden list of the chosen category. */
export function make_details(
  entry_overrides: Partial<media_entry_record>,
  hidden_media_ids: readonly number[] = [],
  details_record: media_entry_details_record | null = null,
): media_details_model {
  return create_media_details_model(make_subject(entry_overrides), create_hidden_media_view(HIDDEN_MEDIA_MODE_HIDE_HIDDEN, hidden_media_ids), details_record);
}

export { read_from_mounted_view } from '../../../kernel/view/mounted_view_test_support';
export { MEDIA_DETAILS_CLASS_NAMES, MEDIA_OPTIONS_CLASS_NAMES } from './media_details_constants';

export const IGNORE_VIEW_REPORTS: entry_view_listener = {
  entry_opened: () => undefined,
  item_entered_view: () => undefined,
  item_left_view: () => undefined,
  view_scrolled: () => undefined,
};
