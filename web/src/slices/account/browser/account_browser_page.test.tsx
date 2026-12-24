import { describe, expect, test } from 'vitest';
import { create_account_browser_page } from './account_browser_page';

describe('create_account_browser_page', () => {
  test('clears a read fragment in place, without a new history entry', () => {
    const browser_page = create_account_browser_page(window);
    window.location.hash = '#access_token=address_bar_token';
    const entry_count = window.history.length;
    expect(browser_page.read_fragment()).toBe('#access_token=address_bar_token');
    browser_page.clear_fragment();
    expect(browser_page.read_fragment()).toBe('');
    expect(window.history.length).toBe(entry_count);
  });
});
