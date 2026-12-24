import type { failed_trailer_memory, start_trailer_player, trailer_player } from './trailer_player';

export interface trailer_session_parts {
  readonly trailer_id: string;
  readonly mount_element: HTMLElement;
  readonly failed_trailers: failed_trailer_memory;
  readonly start_player: start_trailer_player;
  readonly on_player_change: (has_player: boolean) => void;
}

export interface trailer_session {
  readonly set_visible: (is_visible: boolean) => void;
  readonly dispose: () => void;
}

/**
 * The life of one trailer player: started the first time the trailer is in view, kept so scrolling back does not
 * rebuild it, paused while out of view, and removed for good when the video cannot be embedded.
 */
export function create_trailer_session(parts: trailer_session_parts): trailer_session {
  let player: trailer_player | null = null;
  let is_started = false;
  let is_finished = false;

  function finish(): void {
    is_finished = true;
    player?.destroy();
    player = null;
  }

  function handle_embed_error(): void {
    finish();
    parts.on_player_change(false);
    // A failure that cannot be saved only means the player is tried again next time.
    parts.failed_trailers.remember_failure(parts.trailer_id).catch(() => undefined);
  }

  async function start(): Promise<void> {
    const is_waiting = await parts.failed_trailers.is_waiting_for_retry(parts.trailer_id).catch(() => false);
    if (is_waiting || is_finished) {
      return;
    }
    let started_player: trailer_player;
    try {
      started_player = await parts.start_player(parts.mount_element, parts.trailer_id, handle_embed_error);
    } catch {
      // The player script did not load: not the video's fault, so nothing is remembered and the next view retries.
      is_started = false;
      return;
    }
    // The popup may have closed, or the video failed, while the player was being made.
    if (is_finished as boolean) {
      started_player.destroy();
      return;
    }
    player = started_player;
    parts.on_player_change(true);
  }

  return {
    set_visible: (is_visible) => {
      if (!is_visible) {
        player?.pause();
      } else if (!is_started && !is_finished) {
        is_started = true;
        void start();
      }
    },
    dispose: finish,
  };
}
