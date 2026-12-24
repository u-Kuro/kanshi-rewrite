import type { key_value_storage } from '../../../kernel';
import { COLOR_SCHEME_ENTRY } from '../core/color_scheme_entry';
import type { color_scheme } from '../core/color_scheme_entry';
import { read_first_paint_cache } from '../core/first_paint_cache';

/** The styles choose the palette from this attribute, which is named after the setting. */
export function apply_color_scheme(chosen_color_scheme: color_scheme, root_element: HTMLElement): void {
  root_element.dataset[COLOR_SCHEME_ENTRY.entry_name] = chosen_color_scheme;
}

/** First paint cannot wait for IndexedDB, so it takes the last saved choice from the cache. */
export function apply_cached_color_scheme(first_paint_storage: key_value_storage, root_element: HTMLElement): void {
  apply_color_scheme(read_first_paint_cache(first_paint_storage)?.color_scheme ?? COLOR_SCHEME_ENTRY.default_value, root_element);
}
