import { For } from 'solid-js';
import type { media_card_model } from '../core/media_card_model';
import { MediaCard } from './media_card';
import { MEDIA_GRID_CLASS_NAMES } from './media_grid_constants';

export interface media_grid_props {
  readonly cards: readonly media_card_model[];
  readonly on_open: (media_id: number) => void;
  readonly on_open_options: (media_id: number) => void;
}

/** A page of media cards in the order given. */
export function MediaGrid(props: media_grid_props) {
  return (
    <ul class={MEDIA_GRID_CLASS_NAMES.grid}>
      <For each={props.cards} keyed={(card) => card.media_id}>
        {(card) => <MediaCard card={card()} on_open={props.on_open} on_open_options={props.on_open_options} />}
      </For>
    </ul>
  );
}
