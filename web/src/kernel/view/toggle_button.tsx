import type { JSX } from '@solidjs/web';
import { resolve_label } from '../labels/label_lookup';
import type { label_key } from '../labels/label_texts';
import { MIXED_PRESSED_STATE, TOGGLE_BUTTON_CLASS_NAMES } from './toggle_button_constants';
import './toggle_button.scss';

export type pressed_state = boolean | typeof MIXED_PRESSED_STATE;

export interface toggle_button_props {
  readonly label: label_key;
  readonly is_pressed: pressed_state;
  readonly on_press: () => void;
}

export function ToggleButton(props: toggle_button_props) {
  return (
    <button type="button" class={TOGGLE_BUTTON_CLASS_NAMES.button} aria-pressed={`${props.is_pressed}` as const} onClick={() => props.on_press()}>
      {resolve_label(props.label)}
    </button>
  );
}

export function ToggleButtonRow(props: { readonly children: JSX.Element }) {
  return (
    <div class={TOGGLE_BUTTON_CLASS_NAMES.row} role="group">
      {props.children}
    </div>
  );
}
