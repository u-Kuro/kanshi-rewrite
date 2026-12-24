import { Show } from 'solid-js';
import { resolve_label } from '../../../kernel';
import { LongPressButton } from '../../../kernel/view/long_press_button';
import { create_presence_ref } from '../../../kernel/view/view_presence';
import type { media_card_model } from '../core/media_card_model';
import { format_card_score, format_card_title, format_card_type_badge } from './media_card_text';
import { MediaFactText } from './media_fact_text';
import { MEDIA_GRID_CLASS_NAMES } from './media_grid_constants';
import './media_card.scss';

export interface media_card_props {
  readonly card: media_card_model;
  readonly on_open: (media_id: number) => void;
  readonly on_open_options: (media_id: number) => void;
}

/** One card of the media grid: cover, title, type badge, score and, when the entry is hidden in the chosen category, a marker. Pressing it opens the details, a long press the options. */
export function MediaCard(props: media_card_props) {
  const presence_ref = create_presence_ref(() => props.card.media_id);
  return (
    <li ref={presence_ref} class={MEDIA_GRID_CLASS_NAMES.card}>
      <LongPressButton
        class_name={MEDIA_GRID_CLASS_NAMES.card_open}
        on_press={() => props.on_open(props.card.media_id)}
        on_long_press={() => props.on_open_options(props.card.media_id)}
      >
        <img class={MEDIA_GRID_CLASS_NAMES.card_cover} src={props.card.cover_image_url} alt="" />
        <span class={MEDIA_GRID_CLASS_NAMES.card_title}>{format_card_title(props.card)}</span>
        <MediaFactText fact_text={format_card_type_badge(props.card)} class_name={MEDIA_GRID_CLASS_NAMES.card_type_badge} />
        <MediaFactText fact_text={format_card_score(props.card)} class_name={MEDIA_GRID_CLASS_NAMES.card_score} />
        <Show when={props.card.is_hidden_in_category}>
          <span class={MEDIA_GRID_CLASS_NAMES.card_hidden_marker}>{resolve_label('media_hidden_marker')}</span>
        </Show>
      </LongPressButton>
    </li>
  );
}
