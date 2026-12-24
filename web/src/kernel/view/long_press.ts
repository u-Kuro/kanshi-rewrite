import { LONG_PRESS_MILLISECONDS, LONG_PRESS_MOVE_TOLERANCE_PIXELS, PRIMARY_POINTER_BUTTON } from './long_press_constants';

export interface long_press_actions {
  readonly on_press: () => void;
  readonly on_long_press: () => void;
}

/**
 * Tells a press from a long press on one element. A right click and the context menu key count as a long press, and the
 * click that ends a long press is not a press. The owner of the element calls cancel_press when the element goes away.
 */
export function create_long_press(actions: long_press_actions) {
  let pending_timer: ReturnType<typeof setTimeout> | undefined;
  let start_position = { client_x: 0, client_y: 0 };
  let was_long_pressed = false;

  function cancel_press(): void {
    clearTimeout(pending_timer);
  }
  function forget_long_press(): void {
    was_long_pressed = false;
  }
  function fire_long_press(): void {
    cancel_press();
    was_long_pressed = true;
    actions.on_long_press();
  }
  function start_press(pointer_event: PointerEvent): void {
    forget_long_press();
    cancel_press();
    if (pointer_event.button !== PRIMARY_POINTER_BUTTON) {
      return;
    }
    start_position = { client_x: pointer_event.clientX, client_y: pointer_event.clientY };
    pending_timer = setTimeout(fire_long_press, LONG_PRESS_MILLISECONDS);
  }
  function track_press(pointer_event: PointerEvent): void {
    const travelled_distance = Math.hypot(pointer_event.clientX - start_position.client_x, pointer_event.clientY - start_position.client_y);
    if (travelled_distance > LONG_PRESS_MOVE_TOLERANCE_PIXELS) {
      cancel_press();
    }
  }
  function open_from_menu(menu_event: Event): void {
    menu_event.preventDefault();
    if (!was_long_pressed) {
      fire_long_press();
    }
  }
  function finish_click(): void {
    if (was_long_pressed) {
      forget_long_press();
      return;
    }
    actions.on_press();
  }
  return { start_press, track_press, cancel_press, open_from_menu, forget_long_press, finish_click };
}
