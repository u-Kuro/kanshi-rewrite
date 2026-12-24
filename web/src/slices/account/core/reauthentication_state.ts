import { create_listener_set } from '../../../kernel';

export type reauthentication_listener = (is_required: boolean) => void;

export interface reauthentication_state {
  /** Call when a token is expired or a signed-in request fails authentication. */
  readonly require_reauthentication: () => void;
  readonly is_reauthentication_required: () => boolean;
  /** Call after a successful sign-in or a sign out. */
  readonly clear_reauthentication: () => void;
  /** Tells the listener every change until the returned function is called. */
  readonly watch_reauthentication: (listener: reauthentication_listener) => () => void;
}

/** Raises re-authentication once, however many requests fail; signed-in calls stop while it is required. */
export function create_reauthentication_state(raise_reauthentication: () => void): reauthentication_state {
  let is_required = false;
  const listeners = create_listener_set<Parameters<reauthentication_listener>>();

  function change_to(next_is_required: boolean): void {
    is_required = next_is_required;
    listeners.announce(next_is_required);
  }

  return {
    require_reauthentication: () => {
      if (!is_required) {
        change_to(true);
        raise_reauthentication();
      }
    },
    is_reauthentication_required: () => is_required,
    clear_reauthentication: () => {
      change_to(false);
    },
    watch_reauthentication: listeners.watch,
  };
}
