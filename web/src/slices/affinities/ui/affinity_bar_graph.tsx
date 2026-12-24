import { For } from 'solid-js';
import type { affinity_bar } from '../core/affinity_view';
import { AFFINITY_BAR_KIND_CLASS_NAMES, AFFINITY_SCREEN_CLASS_NAMES, PERCENT_PER_BAR_SHARE } from './affinity_screen_constants';
import { format_affinity_value } from './affinity_value_text';

/** One horizontal bar per item, in the order given: name, signed value, and a bar as long as the share. */
export function AffinityBarGraph(props: { readonly bars: readonly affinity_bar[] }) {
  return (
    <ol class={AFFINITY_SCREEN_CLASS_NAMES.graph}>
      <For each={props.bars}>
        {(bar) => (
          <li class={`${AFFINITY_SCREEN_CLASS_NAMES.bar} ${AFFINITY_BAR_KIND_CLASS_NAMES[bar.kind]}`}>
            <span class={AFFINITY_SCREEN_CLASS_NAMES.bar_name}>{bar.item_name}</span>
            <span class={AFFINITY_SCREEN_CLASS_NAMES.bar_value}>{format_affinity_value(bar.affinity_value)}</span>
            <span class={AFFINITY_SCREEN_CLASS_NAMES.bar_track} aria-hidden="true">
              <span class={AFFINITY_SCREEN_CLASS_NAMES.bar_fill} style={{ width: `${String(bar.bar_share * PERCENT_PER_BAR_SHARE)}%` }} />
            </span>
          </li>
        )}
      </For>
    </ol>
  );
}
