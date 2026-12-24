import { createSignal } from 'solid-js';

const INITIAL_COUNT = 0;
const COUNT_STEP = 1;

export function SignalCounterProbe() {
  const [count, set_count] = createSignal(INITIAL_COUNT);
  return (
    <button type="button" class="signal_counter_probe" onClick={() => set_count((previous_count) => previous_count + COUNT_STEP)}>
      {count()}
    </button>
  );
}
