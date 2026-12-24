import { Show } from 'solid-js';
import { EXTERNAL_LINK_REL, EXTERNAL_LINK_TARGET } from './external_link_constants';

export interface external_link_props {
  readonly link_url: string | null;
  readonly link_text: string;
  readonly class_name: string;
}

/** A link that opens in a new tab, left out when the url is not known. */
export function ExternalLink(props: external_link_props) {
  return (
    <Show when={props.link_url !== null}>
      <a class={props.class_name} href={props.link_url ?? undefined} target={EXTERNAL_LINK_TARGET} rel={EXTERNAL_LINK_REL}>
        {props.link_text}
      </a>
    </Show>
  );
}
