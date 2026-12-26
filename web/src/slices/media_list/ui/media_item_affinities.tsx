import { createSignal, Show } from 'solid-js';
import { ToggleButton } from '../../../kernel/view/toggle_button';
import { TitleAffinityScreen, type title_affinity_screen_props } from '../../affinities';

/** The affinities one title offers: the stored ranking, and a read of the title's own items and tag ranks, made when the view opens as the pool is large. */
export interface media_item_affinities_source extends Pick<title_affinity_screen_props, 'rankings'> {
  readonly load_title_facts: () => Promise<Pick<title_affinity_screen_props, 'item_names' | 'tag_ranks'>>;
}

/** The Item Affinities toggle with the view under it, left out while no recommendation result holds rankings. */
export function MediaItemAffinities(props: { readonly affinities: media_item_affinities_source | null }) {
  const [opened_affinities, set_opened_affinities] = createSignal<title_affinity_screen_props | undefined>(undefined);
  async function toggle_affinities(source: media_item_affinities_source): Promise<void> {
    if (opened_affinities() !== undefined) {
      set_opened_affinities(undefined);
      return;
    }
    const { rankings } = source;
    const title_facts = await source.load_title_facts();
    set_opened_affinities({ rankings, ...title_facts });
  }
  return (
    <Show when={props.affinities}>
      {(affinities) => (
        <>
          <ToggleButton label="item_affinities" is_pressed={opened_affinities() !== undefined} on_press={() => void toggle_affinities(affinities())} />
          <Show when={opened_affinities()}>{(shown_affinities) => <TitleAffinityScreen {...shown_affinities()} />}</Show>
        </>
      )}
    </Show>
  );
}
