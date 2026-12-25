import { For, Show } from 'solid-js';
import { FILTER_CHOICE_ANY, SWITCH_STATE_NO, SWITCH_STATE_YES } from '../filter_condition/filter_condition_constants';
import { resolve_label } from '../labels/label_lookup';
import { type label_key } from '../labels/label_texts';
import { NUMBER_RANGE_MODES } from '../number_range/number_range_constants';
import { is_number_span_mode } from '../number_range/number_range_schema';
import { SET_CHOICE_LABELS, type condition_draft } from '../filter_condition/condition_draft';
import { CONDITION_LABEL_KEYS, RANGE_MODE_LABEL_KEYS } from '../filter_condition/condition_label_keys';
import { CONDITION_PART_CLASS_NAMES } from './condition_part_constants';
import { ToggleButton, ToggleButtonRow } from './toggle_button';
import './condition_parts.scss';

interface draft_part_props {
  readonly draft: condition_draft;
  readonly on_change: (changes: Partial<condition_draft>) => void;
}

interface choice<value_type> {
  readonly value: value_type;
  readonly label: label_key;
}

export function ChoiceRow<value_type>(props: { readonly choices: readonly choice<value_type>[]; readonly selected: value_type; readonly on_choose: (value: value_type) => void }) {
  return (
    <ToggleButtonRow>
      <For each={props.choices}>
        {(option) => <ToggleButton label={option.label} is_pressed={option.value === props.selected} on_press={() => props.on_choose(option.value)} />}
      </For>
    </ToggleButtonRow>
  );
}

const SET_CHOICE_OPTIONS = SET_CHOICE_LABELS.map((value) => ({ value, label: value }));
const RANGE_MODE_CHOICES = NUMBER_RANGE_MODES.map((value) => ({ value, label: RANGE_MODE_LABEL_KEYS[value] }));
const SWITCH_CHOICES = [
  { value: SWITCH_STATE_YES, label: CONDITION_LABEL_KEYS.switch_yes },
  { value: SWITCH_STATE_NO, label: CONDITION_LABEL_KEYS.switch_no },
] as const;

type set_part_props = draft_part_props & {
  readonly options: readonly string[];
  /** Names an option whose value is not readable as it is. */
  readonly option_label?: ((value: string) => string) | undefined;
  /** For a set that only names things, where including and excluding mean nothing. */
  readonly is_choice_hidden?: boolean;
};

export function SetPart(props: set_part_props) {
  const toggle_value = (value: string) =>
    props.on_change({ values: props.draft.values.includes(value) ? props.draft.values.filter((kept) => kept !== value) : [...props.draft.values, value] });
  return (
    <>
      <Show when={!props.is_choice_hidden}>
        <ChoiceRow choices={SET_CHOICE_OPTIONS} selected={props.draft.set_choice} on_choose={(picked) => props.on_change({ set_choice: picked })} />
      </Show>
      <div class={CONDITION_PART_CLASS_NAMES.values}>
        <For each={props.options}>
          {(value) => (
            <label>
              <input type="checkbox" checked={props.draft.values.includes(value)} onChange={() => toggle_value(value)} />
              {props.option_label?.(value) ?? value}
            </label>
          )}
        </For>
      </div>
    </>
  );
}

function EdgeBox(props: { readonly label: label_key; readonly edge_text: string; readonly on_type: (edge_text: string) => void }) {
  return (
    <label>
      {resolve_label(props.label)}
      <input type="number" value={props.edge_text} onInput={(event) => props.on_type(event.currentTarget.value)} />
    </label>
  );
}

/** The mode comes first, because it decides which boxes follow. */
export function NumberPart(props: draft_part_props) {
  return (
    <>
      <ChoiceRow choices={RANGE_MODE_CHOICES} selected={props.draft.range_mode} on_choose={(picked) => props.on_change({ range_mode: picked })} />
      <Show
        when={is_number_span_mode(props.draft.range_mode)}
        fallback={<EdgeBox label={RANGE_MODE_LABEL_KEYS[props.draft.range_mode]} edge_text={props.draft.edge_text} on_type={(typed) => props.on_change({ edge_text: typed })} />}
      >
        <EdgeBox label={CONDITION_LABEL_KEYS.range_from} edge_text={props.draft.lower_text} on_type={(typed) => props.on_change({ lower_text: typed })} />
        <EdgeBox label={CONDITION_LABEL_KEYS.range_to} edge_text={props.draft.upper_text} on_type={(typed) => props.on_change({ upper_text: typed })} />
        <ToggleButton label={CONDITION_LABEL_KEYS.exclusive} is_pressed={props.draft.is_exclusive} on_press={() => props.on_change({ is_exclusive: !props.draft.is_exclusive })} />
      </Show>
      <ToggleButton
        label={CONDITION_LABEL_KEYS.missing}
        is_pressed={props.draft.include_missing}
        on_press={() => props.on_change({ include_missing: !props.draft.include_missing })}
      />
    </>
  );
}

/** Yes, No or neither: pressing the pressed one returns to neither, which adds nothing. */
export function SwitchPart(props: draft_part_props) {
  return (
    <ChoiceRow
      choices={SWITCH_CHOICES}
      selected={props.draft.switch_state}
      on_choose={(picked) => props.on_change({ switch_state: picked === props.draft.switch_state ? FILTER_CHOICE_ANY : picked })}
    />
  );
}
