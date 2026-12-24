import { createSignal, onSettled, Show, untrack } from 'solid-js';
import { resolve_label } from '../../../kernel';
import { ExternalLink } from '../../../kernel/view/external_link';
import { LAZY_IMAGE_LOADING } from '../../../kernel/view/image_constants';
import type { failed_trailer_memory, start_trailer_player } from '../browser/trailer_player';
import { create_trailer_session } from '../browser/trailer_session';
import { build_trailer_watch_url } from '../core/trailer_watch_url';
import { TRAILER_VIEW_CLASS_NAMES } from './trailer_view_constants';
import './trailer_view.scss';

export interface trailer_view_props {
  readonly trailer_id: string;
  readonly cover_image_url: string;
  /** The keyword search for other videos, or null when the media has no title. */
  readonly search_url: string | null;
  readonly failed_trailers: failed_trailer_memory;
  readonly start_player: start_trailer_player;
}

/** One YouTube trailer: the embedded player, or the cover and an external open while there is none (D21, D22). */
export function TrailerView(props: trailer_view_props) {
  let view_element!: HTMLDivElement;
  let mount_element!: HTMLDivElement;
  const [has_player, set_has_player] = createSignal(false);
  onSettled(() => {
    const session = untrack(() =>
      create_trailer_session({
        trailer_id: props.trailer_id,
        mount_element,
        failed_trailers: props.failed_trailers,
        start_player: props.start_player,
        on_player_change: set_has_player,
      }),
    );
    const visibility_observer = new IntersectionObserver((changes) => session.set_visible(changes.at(-1)?.isIntersecting === true));
    visibility_observer.observe(view_element);
    return () => {
      visibility_observer.disconnect();
      session.dispose();
    };
  });
  return (
    <div ref={view_element} class={TRAILER_VIEW_CLASS_NAMES.view}>
      <Show when={!has_player()}>
        <img class={TRAILER_VIEW_CLASS_NAMES.cover} src={props.cover_image_url} alt="" loading={LAZY_IMAGE_LOADING} />
        <ExternalLink
          link_url={build_trailer_watch_url(props.trailer_id)}
          link_text={resolve_label('watch_on_youtube')}
          class_name={TRAILER_VIEW_CLASS_NAMES.watch}
        />
      </Show>
      <div ref={mount_element} class={TRAILER_VIEW_CLASS_NAMES.player} />
      <ExternalLink link_url={props.search_url} link_text={resolve_label('search_on_youtube')} class_name={TRAILER_VIEW_CLASS_NAMES.search} />
    </div>
  );
}
