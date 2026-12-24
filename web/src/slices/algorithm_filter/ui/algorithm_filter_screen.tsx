import { For, Show } from 'solid-js';
import { FEATURE_LABEL_KEYS, resolve_label } from '../../../kernel';
import { ToggleButton, ToggleButtonRow } from '../../../kernel/view/toggle_button';
import type { algorithm_feature_name } from '../core/algorithm_features';
import { ALGORITHM_FILTER_SECTIONS, included_state_of } from '../core/algorithm_filter_sections';
import { ALGORITHM_FILTER_SCREEN_CLASS_NAMES } from './algorithm_filter_screen_constants';
import './algorithm_filter_screen.scss';

export interface algorithm_filter_screen_props {
  readonly excluded_features: readonly algorithm_feature_name[];
  readonly on_set_excluded: (feature_names: readonly algorithm_feature_name[], is_excluded: boolean) => void;
}

/** Which features the recommender learns from: a pressed button is included. A group button sets all of its members. */
export function AlgorithmFilterScreen(props: algorithm_filter_screen_props) {
  const included_state = (feature_names: readonly algorithm_feature_name[]) => included_state_of(feature_names, props.excluded_features);

  /** A fully included choice is left out; one that is left out or mixed comes back in. */
  const toggle_features = (feature_names: readonly algorithm_feature_name[]) =>
    props.on_set_excluded(feature_names, included_state(feature_names) === true);

  return (
    <section class={ALGORITHM_FILTER_SCREEN_CLASS_NAMES.screen}>
      <h2>{resolve_label('algorithm_filter_view')}</h2>
      <p>{resolve_label('algorithm_filter_hint')}</p>
      <For each={ALGORITHM_FILTER_SECTIONS}>
        {(section) => (
          <div class={ALGORITHM_FILTER_SCREEN_CLASS_NAMES.section}>
            <Show when={section.has_group_toggle} fallback={<h3>{resolve_label(section.label)}</h3>}>
              <ToggleButton
                label={section.label}
                is_pressed={included_state(section.feature_names)}
                on_press={() => toggle_features(section.feature_names)}
              />
            </Show>
            <ToggleButtonRow>
              <For each={section.feature_names}>
                {(feature_name) => (
                  <ToggleButton
                    label={FEATURE_LABEL_KEYS[feature_name]}
                    is_pressed={included_state([feature_name])}
                    on_press={() => toggle_features([feature_name])}
                  />
                )}
              </For>
            </ToggleButtonRow>
          </div>
        )}
      </For>
    </section>
  );
}
