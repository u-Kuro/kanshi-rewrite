import { type hidden_media_mode } from '../../../kernel';
import {
  HIDDEN_MEDIA_MODE_HIDE_HIDDEN,
  HIDDEN_MEDIA_MODE_SHOW_ALL,
  HIDDEN_MEDIA_MODE_SHOW_ONLY_HIDDEN,
} from './media_filter_constants';
import type { media_filter_subject } from './media_filter_subject';

export { DEFAULT_HIDDEN_MEDIA_MODE } from '../../../kernel';
export type { hidden_media_mode } from '../../../kernel';

/** One category's hidden list read through one of the three modes (D39). The mode and the list belong to the category, so every category answers on its own. */
export interface hidden_media_view {
  readonly view_mode: hidden_media_mode;
  readonly hidden_media_ids: ReadonlySet<number>;
}

export function create_hidden_media_view(chosen_mode: hidden_media_mode, category_hidden_ids: Iterable<number>): hidden_media_view {
  return { view_mode: chosen_mode, hidden_media_ids: new Set(category_hidden_ids) };
}

const SUBJECT_PASSES_BY_MODE: Readonly<Record<hidden_media_mode, (is_subject_hidden: boolean) => boolean>> = {
  [HIDDEN_MEDIA_MODE_HIDE_HIDDEN]: (is_subject_hidden) => !is_subject_hidden,
  [HIDDEN_MEDIA_MODE_SHOW_ONLY_HIDDEN]: (is_subject_hidden) => is_subject_hidden,
  [HIDDEN_MEDIA_MODE_SHOW_ALL]: () => true,
};

/** Whether one media id is in the hidden list of this view, whatever the mode is. */
export function is_media_hidden_in_view(hidden_view: hidden_media_view, media_id: number): boolean {
  return hidden_view.hidden_media_ids.has(media_id);
}

/** A hidden id that no subject has changes nothing; the list may hold ids the catalog dropped. */
export function does_subject_pass_hidden_media_view(hidden_view: hidden_media_view, subject: media_filter_subject): boolean {
  return SUBJECT_PASSES_BY_MODE[hidden_view.view_mode](is_media_hidden_in_view(hidden_view, subject.entry.media_id));
}
