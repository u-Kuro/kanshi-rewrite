import type { JSX } from '@solidjs/web';
import { onCleanup } from 'solid-js';
import { create_long_press, type long_press_actions } from './long_press';

export interface long_press_button_props extends long_press_actions {
  readonly class_name: string;
  readonly children: JSX.Element;
}

/** A button that tells a press from a long press, for the entries of a list. */
export function LongPressButton(props: long_press_button_props) {
  const long_press = create_long_press({ on_press: () => props.on_press(), on_long_press: () => props.on_long_press() });
  onCleanup(long_press.cancel_press);
  return (
    <button type="button" class={props.class_name}
      onClick={long_press.finish_click}
      onPointerDown={long_press.start_press}
      onPointerMove={long_press.track_press}
      onPointerUp={long_press.cancel_press}
      onPointerCancel={long_press.cancel_press}
      onPointerLeave={long_press.cancel_press}
      onContextMenu={long_press.open_from_menu}
      onKeyDown={long_press.forget_long_press}
    >
      {props.children}
    </button>
  );
}
