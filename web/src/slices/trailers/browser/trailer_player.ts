export interface trailer_player {
  readonly pause: () => void;
  /** Removes everything the player added to its mount element. */
  readonly destroy: () => void;
}

export type start_trailer_player = (mount_element: HTMLElement, trailer_id: string, on_embed_error: () => void) => Promise<trailer_player>;

/** The videos that failed to play on this device and still wait for their next try (D22). */
export interface failed_trailer_memory {
  readonly is_waiting_for_retry: (trailer_id: string) => Promise<boolean>;
  readonly remember_failure: (trailer_id: string) => Promise<void>;
}

/** What every trailer view needs from the device, made once by the app. */
export interface trailer_services {
  readonly failed_trailers: failed_trailer_memory;
  readonly start_player: start_trailer_player;
}
