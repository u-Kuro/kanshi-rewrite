import { createSignal, type Accessor } from 'solid-js';

/** A value read from storage: undefined until the first read resolves, and read again on demand. */
export function create_stored_value<read_result>(read_value: () => Promise<read_result>): readonly [Accessor<read_result | undefined>, () => Promise<void>] {
  const [shown_value, set_shown_value] = createSignal<read_result | undefined>(undefined);
  async function reload(): Promise<void> {
    const loaded_value = await read_value();
    set_shown_value(() => loaded_value);
  }
  void reload();
  return [shown_value, reload];
}
