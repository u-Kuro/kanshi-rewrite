import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { create_long_press } from './long_press';
import { LONG_PRESS_MILLISECONDS, LONG_PRESS_MOVE_TOLERANCE_PIXELS, PRIMARY_POINTER_BUTTON } from './long_press_constants';

// These tests run without a DOM, so the pointer event holds only what the long press reads.
function make_pointer_event(client_x: number): PointerEvent {
  const pointer_event = new Event('pointerdown');
  const readings = [['button', PRIMARY_POINTER_BUTTON], ['clientX', client_x], ['clientY', 0]] as const;
  for (const [property_name, reading] of readings) {
    Object.defineProperty(pointer_event, property_name, { value: reading });
  }
  return pointer_event as PointerEvent;
}

/** A long press with a finger already down, and the count of each action so far. */
function put_finger_down() {
  const on_press = vi.fn();
  const on_long_press = vi.fn();
  const long_press = create_long_press({ on_press, on_long_press });
  long_press.start_press(make_pointer_event(0));
  const rest_finger = () => vi.advanceTimersByTime(LONG_PRESS_MILLISECONDS);
  const count_actions = () => ({ presses: on_press.mock.calls.length, long_presses: on_long_press.mock.calls.length });
  return { long_press, rest_finger, count_actions };
}

describe('long press', () => {
  beforeAll(() => {
    vi.useFakeTimers();
  });
  afterAll(() => {
    vi.useRealTimers();
  });

  it('treats a short press as a press', () => {
    const touched = put_finger_down();
    touched.long_press.cancel_press();
    touched.long_press.finish_click();
    touched.rest_finger();
    expect(touched.count_actions()).toEqual({ presses: 1, long_presses: 0 });
  });

  it('fires once after the wait, ignores the menu event and the click that follow, then presses again', () => {
    const { long_press, rest_finger, count_actions } = put_finger_down();
    rest_finger();
    long_press.open_from_menu(new Event('contextmenu'));
    long_press.finish_click();
    expect(count_actions()).toEqual({ presses: 0, long_presses: 1 });
    long_press.finish_click();
    expect(count_actions().presses).toBe(1);
  });

  it('does not fire when the finger travels, as in a scroll', () => {
    const scrolled = put_finger_down();
    scrolled.long_press.track_press(make_pointer_event(LONG_PRESS_MOVE_TOLERANCE_PIXELS + 1));
    scrolled.rest_finger();
    expect(scrolled.count_actions().long_presses).toBe(0);
  });

  it('takes a context menu request as a long press and replaces the browser menu', () => {
    const menu_event = new Event('contextmenu', { cancelable: true });
    const clicked = put_finger_down();
    clicked.long_press.open_from_menu(menu_event);
    expect(menu_event.defaultPrevented && clicked.count_actions().long_presses === 1).toBe(true);
  });
});
