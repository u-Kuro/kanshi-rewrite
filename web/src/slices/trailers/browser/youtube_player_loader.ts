import { SCRIPT_ELEMENT_NAME } from '../../../kernel/view/element_names';
import { YOUTUBE_API_NAMES, YOUTUBE_IFRAME_API_URL, YOUTUBE_PLAYER_VARIABLES } from '../core/youtube_constants';
import type { start_trailer_player } from './trailer_player';

interface youtube_player_options {
  readonly [YOUTUBE_API_NAMES.video_id]: string;
  readonly [YOUTUBE_API_NAMES.player_variables]: typeof YOUTUBE_PLAYER_VARIABLES;
  readonly events: { readonly [YOUTUBE_API_NAMES.on_error]: () => void };
}

interface youtube_player {
  readonly destroy: () => void;
  /** Added by the API once the player is ready. */
  readonly [YOUTUBE_API_NAMES.pause_video]?: () => void;
}

interface youtube_iframe_api {
  readonly [YOUTUBE_API_NAMES.player_class]: new (target_element: HTMLElement, options: youtube_player_options) => youtube_player;
}

type youtube_page = Window & {
  [YOUTUBE_API_NAMES.namespace]?: youtube_iframe_api;
  [YOUTUBE_API_NAMES.ready_callback]?: () => void;
};

let requested_api: Promise<youtube_iframe_api> | null = null;

function add_api_script(): Promise<youtube_iframe_api> {
  const page: youtube_page = window;
  return new Promise((resolve, reject) => {
    const script_element = document.createElement(SCRIPT_ELEMENT_NAME);
    script_element.src = YOUTUBE_IFRAME_API_URL;
    script_element.onerror = () => {
      script_element.remove();
      requested_api = null;
      reject(new Error('The YouTube player script did not load'));
    };
    page[YOUTUBE_API_NAMES.ready_callback] = () => {
      const loaded_api = page[YOUTUBE_API_NAMES.namespace];
      if (loaded_api !== undefined) {
        resolve(loaded_api);
      }
    };
    document.head.append(script_element);
  });
}

/** Adds the official script on the first trailer shown (D165), then puts a player inside the mount element. */
export const start_youtube_player: start_trailer_player = async (mount_element, trailer_id, on_embed_error) => {
  requested_api ??= add_api_script();
  const loaded_api = await requested_api;
  // The API replaces its target with the iframe, so it gets an element of its own.
  const target_element = document.createElement('div');
  mount_element.append(target_element);
  const player = new loaded_api[YOUTUBE_API_NAMES.player_class](target_element, {
    [YOUTUBE_API_NAMES.video_id]: trailer_id,
    [YOUTUBE_API_NAMES.player_variables]: YOUTUBE_PLAYER_VARIABLES,
    events: { [YOUTUBE_API_NAMES.on_error]: on_embed_error },
  });
  return {
    pause: () => player[YOUTUBE_API_NAMES.pause_video]?.(),
    destroy: () => {
      player.destroy();
      mount_element.replaceChildren();
    },
  };
};
