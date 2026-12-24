import { afterEach, expect, test, vi } from 'vitest';
import { create_view_presence } from './view_presence';
import { install_presence_observer_stand_in } from './view_presence_test_support';

const ITEM_ID = 11;

afterEach(() => {
  vi.unstubAllGlobals();
});

function start_recorded_presence() {
  const observer = install_presence_observer_stand_in();
  const listener = { item_entered_view: vi.fn(), item_left_view: vi.fn(), view_scrolled: vi.fn() };
  return { observer, listener, presence: create_view_presence(listener) };
}

test('a watched item is reported when it enters and leaves the view and when its watch ends', () => {
  const { observer, listener, presence } = start_recorded_presence();
  const item_element = document.createElement('div');
  const end_watch = presence.watch_item(item_element, ITEM_ID);
  observer.change_visibility([item_element], true);
  expect(listener.item_entered_view.mock.calls).toEqual([[ITEM_ID]]);
  observer.change_visibility([item_element], false);
  end_watch();
  expect(listener.item_left_view.mock.calls).toEqual([[ITEM_ID], [ITEM_ID]]);
  presence.stop();
});

test('a scroll anywhere on the page is reported until the presence stops', () => {
  const { listener, presence } = start_recorded_presence();
  const scrolled_element = document.body.appendChild(document.createElement('div'));
  scrolled_element.dispatchEvent(new Event('scroll'));
  presence.stop();
  scrolled_element.dispatchEvent(new Event('scroll'));
  scrolled_element.remove();
  expect(listener.view_scrolled).toHaveBeenCalledTimes(1);
});
