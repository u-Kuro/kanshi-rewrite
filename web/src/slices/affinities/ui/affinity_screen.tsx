import { createSignal, For, Show } from 'solid-js';
import { resolve_label, type label_key } from '../../../kernel';
import { ToggleButton, ToggleButtonRow } from '../../../kernel/view/toggle_button';
import type { affinity_kind, affinity_ranking_record } from '../../recommendations';
import { list_affinity_bars, list_ranked_groups } from '../core/affinity_view';
import { AFFINITY_GROUP_LABEL_KEYS, AFFINITY_KIND_LABEL_KEYS, FILTER_AFFINITY_KINDS } from '../core/affinity_view_constants';
import type { affinity_group_name } from '../core/affinity_view_constants';
import { AffinityBarGraph } from './affinity_bar_graph';
import { AFFINITY_SCREEN_CLASS_NAMES } from './affinity_screen_constants';
import './affinity_screen.scss';

export interface affinity_screen_props {
  readonly rankings: Readonly<affinity_ranking_record>;
  /** The home screen's own heading when not given. */
  readonly heading_label?: label_key;
  /** The tag ranks of the one title the view is about. */
  readonly tag_ranks?: ReadonlyMap<string, number> | undefined;
}

/** The ranked affinities: pick one feature group, choose which kinds to see, read one bar per item. */
export function AffinityScreen(props: affinity_screen_props) {
  const [chosen_group_name, set_chosen_group_name] = createSignal<affinity_group_name | undefined>(undefined);
  const [shown_kinds, set_shown_kinds] = createSignal<ReadonlySet<affinity_kind>>(new Set(FILTER_AFFINITY_KINDS));

  const offered_group_names = () => list_ranked_groups(props.rankings);

  /** The chosen group while the ranking still holds it, else the first one offered. */
  function shown_group_name(): affinity_group_name | undefined {
    const group_names = offered_group_names();
    const chosen_name = chosen_group_name();
    return chosen_name !== undefined && group_names.includes(chosen_name) ? chosen_name : group_names[0];
  }

  function shown_bars() {
    const group_name = shown_group_name();
    return group_name === undefined ? [] : list_affinity_bars(props.rankings, group_name, shown_kinds(), props.tag_ranks);
  }

  function toggle_kind(kind: affinity_kind): void {
    const next_kinds = new Set(shown_kinds());
    if (!next_kinds.delete(kind)) {
      next_kinds.add(kind);
    }
    set_shown_kinds(next_kinds);
  }

  return (
    <section class={AFFINITY_SCREEN_CLASS_NAMES.screen}>
      <h2>{resolve_label(props.heading_label ?? 'affinities_view')}</h2>
      <ToggleButtonRow>
        <For each={offered_group_names()}>
          {(group_name) => (
            <ToggleButton
              label={AFFINITY_GROUP_LABEL_KEYS[group_name]}
              is_pressed={shown_group_name() === group_name}
              on_press={() => set_chosen_group_name(group_name)}
            />
          )}
        </For>
      </ToggleButtonRow>
      <ToggleButtonRow>
        <For each={FILTER_AFFINITY_KINDS}>
          {(kind) => <ToggleButton label={AFFINITY_KIND_LABEL_KEYS[kind]} is_pressed={shown_kinds().has(kind)} on_press={() => toggle_kind(kind)} />}
        </For>
        <ToggleButton
          label="affinity_mix"
          is_pressed={FILTER_AFFINITY_KINDS.every((kind) => shown_kinds().has(kind))}
          on_press={() => set_shown_kinds(new Set(FILTER_AFFINITY_KINDS))}
        />
      </ToggleButtonRow>
      <Show when={shown_bars().length > 0} fallback={<p class={AFFINITY_SCREEN_CLASS_NAMES.empty}>{resolve_label('affinities_empty')}</p>}>
        <AffinityBarGraph bars={shown_bars()} />
      </Show>
    </section>
  );
}
