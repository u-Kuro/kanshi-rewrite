import { For, Show } from 'solid-js';

export interface media_fact_chips_props {
  readonly chip_texts: readonly string[];
  readonly list_class_name: string;
  readonly chip_class_name: string;
}

/** One list fact of an entry as a row of chips, left out when the entry has none. */
export function MediaFactChips(props: media_fact_chips_props) {
  return (
    <Show when={props.chip_texts.length > 0}>
      <ul class={props.list_class_name}>
        <For each={props.chip_texts}>{(chip_text) => <li class={props.chip_class_name}>{chip_text}</li>}</For>
      </ul>
    </Show>
  );
}
