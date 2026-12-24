import { Show } from 'solid-js';

export interface media_fact_text_props {
  readonly fact_text: string | undefined;
  readonly class_name: string;
}

/** One fact of an entry as plain text, left out when the entry has no such fact. */
export function MediaFactText(props: media_fact_text_props) {
  return (
    <Show when={props.fact_text !== undefined}>
      <span class={props.class_name}>{props.fact_text}</span>
    </Show>
  );
}
