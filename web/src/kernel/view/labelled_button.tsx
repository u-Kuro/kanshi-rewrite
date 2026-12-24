import { resolve_label } from '../labels/label_lookup';
import type { label_key } from '../labels/label_texts';

export interface labelled_button_props {
  readonly label: label_key;
  readonly on_press: () => void;
  readonly is_disabled?: boolean;
  /** Set only on a button that stays on or off, such as one choice of a mode. */
  readonly is_pressed?: boolean;
}

/** One text button: the wording comes from the kernel label table so every button reads the same. */
export function LabelledButton(props: labelled_button_props) {
  return (
    <button
      type="button"
      disabled={props.is_disabled ?? false}
      aria-pressed={props.is_pressed === undefined ? undefined : `${props.is_pressed}`}
      onClick={() => {
        props.on_press();
      }}
    >
      {resolve_label(props.label)}
    </button>
  );
}
