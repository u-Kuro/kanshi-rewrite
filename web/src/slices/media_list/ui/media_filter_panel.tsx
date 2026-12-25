import { createSignal, For, Match, Show, Switch } from 'solid-js';
import { CONDITION_KIND_NUMBER, CONDITION_KIND_SET, CONDITION_KIND_SWITCH, FILTER_FIELD_LABEL_KEYS, create_default_media_filters, is_filter_condition_active, resolve_label, type condition_draft } from '../../../kernel';
import { NumberPart, SetPart, SwitchPart } from '../../../kernel/view/condition_parts';
import { build_media_filters, is_number_draft_valid, read_draft_condition, read_media_filter_drafts, type media_filter_drafts } from '../core/media_filter_drafts';
import { MATCH_ANY_FILTER_FIELD, USER_STATUS_NOT_ON_LIST } from '../core/media_filter_constants';
import { CONDITION_FILTER_FIELD_NAMES, is_set_filter_field, read_filter_field_kind, type condition_filter_field_name, type set_filter_field_name } from '../core/media_filter_field_lists';
import type { media_filter_record } from '../core/media_filter_record';
import { MEDIA_FILTER_PANEL_CLASS_NAMES } from './media_filter_panel_constants';
import './media_filter_panel.scss';

export interface media_filter_panel_props {
  readonly filters: media_filter_record;
  readonly value_options: (field_name: set_filter_field_name) => readonly string[];
  readonly on_apply: (filters: media_filter_record) => void;
}

interface filter_section_props {
  readonly field_name: condition_filter_field_name;
  readonly drafts: media_filter_drafts;
  readonly value_options: media_filter_panel_props['value_options'];
  readonly on_change: (field_name: condition_filter_field_name, changes: Partial<condition_draft>) => void;
}

/** What one choice of a set filter reads as. A status the user's list does not have is shown as unseen. */
function label_of_option(field_name: condition_filter_field_name, value: string): string {
  if (field_name === MATCH_ANY_FILTER_FIELD) {
    return resolve_label(FILTER_FIELD_LABEL_KEYS[value as set_filter_field_name]);
  }
  return value === USER_STATUS_NOT_ON_LIST ? resolve_label('user_status_unseen') : value;
}

/** One filter. Its widgets exist only while it is open, since the studio and tag lists are very long. */
function FilterSection(props: filter_section_props) {
  const [is_open, set_is_open] = createSignal(false);
  const names_filters = () => props.field_name === MATCH_ANY_FILTER_FIELD;
  const condition_kind = () => read_filter_field_kind(props.field_name);
  const draft = () => props.drafts.conditions[props.field_name];
  const change_draft = (changes: Partial<condition_draft>) => props.on_change(props.field_name, changes);
  const offered_values = () => (is_set_filter_field(props.field_name) ? props.value_options(props.field_name) : []);
  return (
    <section aria-label={resolve_label(FILTER_FIELD_LABEL_KEYS[props.field_name])}>
      <button
        type="button"
        class={MEDIA_FILTER_PANEL_CLASS_NAMES.section_title}
        aria-expanded={`${is_open()}` as const}
        data-active={`${is_filter_condition_active(read_draft_condition(condition_kind(), draft()))}`}
        onClick={() => set_is_open((was_open) => !was_open)}
      >
        {resolve_label(FILTER_FIELD_LABEL_KEYS[props.field_name])}
      </button>
      <Show when={is_open()}>
        <Switch>
          <Match when={condition_kind() === CONDITION_KIND_SET}>
            <SetPart
              draft={draft()}
              on_change={change_draft}
              options={offered_values()}
              option_label={(value) => label_of_option(props.field_name, value)}
              is_choice_hidden={names_filters()}
            />
          </Match>
          <Match when={condition_kind() === CONDITION_KIND_NUMBER}>
            <NumberPart draft={draft()} on_change={change_draft} />
            <Show when={!is_number_draft_valid(draft())}>
              <p role="alert">{resolve_label('draft_invalid')}</p>
            </Show>
          </Match>
          <Match when={condition_kind() === CONDITION_KIND_SWITCH}>
            <SwitchPart draft={draft()} on_change={change_draft} />
          </Match>
        </Switch>
      </Show>
    </section>
  );
}

/** Every filter of one category. Nothing is handed out until Apply; Reset only clears the panel. */
export function MediaFilterPanel(props: media_filter_panel_props) {
  const [drafts, set_drafts] = createSignal(() => read_media_filter_drafts(props.filters));
  const built_filters = () => build_media_filters(drafts(), props.filters);
  const change_condition = (field_name: condition_filter_field_name, changes: Partial<condition_draft>) =>
    set_drafts((current) => ({ ...current, conditions: { ...current.conditions, [field_name]: { ...current.conditions[field_name], ...changes } } }));
  const apply_filters = () => {
    const filters = built_filters();
    if (filters !== null) {
      props.on_apply(filters);
    }
  };
  return (
    <div class={MEDIA_FILTER_PANEL_CLASS_NAMES.panel}>
      <For each={CONDITION_FILTER_FIELD_NAMES}>
        {(field_name) => (
          <FilterSection
            field_name={field_name}
            drafts={drafts()}
            value_options={props.value_options}
            on_change={change_condition}
          />
        )}
      </For>
      <div class={MEDIA_FILTER_PANEL_CLASS_NAMES.actions}>
        <button type="button" onClick={() => set_drafts(read_media_filter_drafts(create_default_media_filters()))}>
          {resolve_label('filter_reset')}
        </button>
        <button type="button" disabled={built_filters() === null} onClick={apply_filters}>
          {resolve_label('filter_apply')}
        </button>
      </div>
    </div>
  );
}
