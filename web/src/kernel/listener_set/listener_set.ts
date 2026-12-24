/** The listeners of one kind of change. */
export interface listener_set<announced_values extends unknown[]> {
  /** Tells the listener every change until the returned function is called. */
  readonly watch: (listener: (...values: announced_values) => void) => () => void;
  readonly announce: (...values: announced_values) => void;
}

export function create_listener_set<announced_values extends unknown[]>(): listener_set<announced_values> {
  const listeners = new Set<(...values: announced_values) => void>();
  return {
    watch: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    announce: (...values) => {
      listeners.forEach((listener) => {
        listener(...values);
      });
    },
  };
}
