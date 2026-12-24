import { resolve_label } from '../../../kernel';
import type { media_details_model } from '../core/media_details_model';

export interface media_hide_or_show_button_props {
  readonly details: media_details_model;
  readonly class_name: string;
  readonly on_hide: (media_id: number) => void;
  readonly on_show: (media_id: number) => void;
  readonly on_done?: () => void;
}

/** Show when the entry is hidden in the chosen category, and Hide when it is not. */
export function MediaHideOrShowButton(props: media_hide_or_show_button_props) {
  function press_hide_or_show(): void {
    const change_visibility = props.details.is_hidden_in_category ? props.on_show : props.on_hide;
    change_visibility(props.details.media_id);
    props.on_done?.();
  }
  return (
    <button type="button" class={props.class_name} onClick={press_hide_or_show}>
      {resolve_label(props.details.is_hidden_in_category ? 'show_entry' : 'hide_entry')}
    </button>
  );
}
