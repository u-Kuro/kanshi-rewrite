import { afterEach, describe, expect, it } from 'vitest';
import { create_browser_key_value_storage } from '../../../kernel';
import { COLOR_SCHEME_VALUES } from '../core/color_scheme_entry';
import { write_first_paint_cache } from '../core/first_paint_cache';
import { apply_cached_color_scheme } from './color_scheme_application';

const first_paint_storage = create_browser_key_value_storage(window.localStorage);

function read_scheme_applied_at_first_paint(): string | null {
  const root_element = document.createElement('div');
  apply_cached_color_scheme(first_paint_storage, root_element);
  return root_element.getAttribute('data-color_scheme');
}

describe('the color scheme at first paint', () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it('follows the system before anything was saved', () => {
    expect(read_scheme_applied_at_first_paint()).toBe(COLOR_SCHEME_VALUES.system);
  });

  it('takes the saved choice from the cache', () => {
    write_first_paint_cache(first_paint_storage, COLOR_SCHEME_VALUES.light);

    expect(read_scheme_applied_at_first_paint()).toBe(COLOR_SCHEME_VALUES.light);
  });
});
