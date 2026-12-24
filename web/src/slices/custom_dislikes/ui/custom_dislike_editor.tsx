import { CONDITION_KIND_NUMBER, CONDITION_KIND_SET, CONDITION_KIND_SWITCH, resolve_label } from '../../../kernel';
import { createSignal, For, Match, Switch } from 'solid-js';
import { ChoiceRow, NumberPart, SetPart, SwitchPart } from '../../../kernel/view/condition_parts';
import { build_custom_dislike, create_custom_dislike_draft } from '../core/custom_dislike_draft';
import type { custom_dislike_draft } from '../core/custom_dislike_draft';
import { CUSTOM_DISLIKE_FIELDS, CUSTOM_DISLIKE_FIELD_KINDS, CUSTOM_DISLIKE_FIELD_NAMES } from '../core/custom_dislike_fields';
import type { custom_dislike_field_name } from '../core/custom_dislike_fields';
import type { custom_dislike_record } from '../core/custom_dislike_record';
import { CUSTOM_DISLIKE_STRENGTH, CUSTOM_DISLIKE_STRENGTHS } from '../core/custom_dislike_strengths';
import { FIELD_LABEL_KEYS, STRENGTH_LABEL_KEYS } from '../core/custom_dislike_view';
import { CUSTOM_DISLIKES_SCREEN_CLASS_NAMES } from './custom_dislikes_screen_constants';

export interface custom_dislike_editor_props {
  /** The values a set field offers, for example every genre in the catalog. */
  readonly value_options: (field_name: custom_dislike_field_name) => readonly string[];
  readonly on_save: (record: custom_dislike_record) => void;
}

const STRENGTH_CHOICES = CUSTOM_DISLIKE_STRENGTHS.map((strength) => ({ value: strength, label: STRENGTH_LABEL_KEYS[strength] }));

/** Writes one dislike. Saving a field that already has one replaces it. */
export function CustomDislikeEditor(props: custom_dislike_editor_props) {
  const [draft, set_draft] = createSignal(create_custom_dislike_draft(CUSTOM_DISLIKE_FIELDS.type, CUSTOM_DISLIKE_STRENGTH.strong));
  const change_draft = (changes: Partial<custom_dislike_draft>) => set_draft((current) => ({ ...current, ...changes }));
  const start_draft = (field_name: custom_dislike_field_name) => set_draft((current) => create_custom_dislike_draft(field_name, current.strength));
  const field_kind = () => CUSTOM_DISLIKE_FIELD_KINDS[draft().field_name];
  const choose_field = (chosen_name: string) => {
    const field_name = CUSTOM_DISLIKE_FIELD_NAMES.find((candidate_name) => candidate_name === chosen_name);
    if (field_name !== undefined) {
      start_draft(field_name);
    }
  };
  const save_draft = () => {
    const record = build_custom_dislike(draft());
    if (record !== null) {
      props.on_save(record);
      start_draft(record.field_name);
    }
  };
  return (
    <fieldset class={CUSTOM_DISLIKES_SCREEN_CLASS_NAMES.editor}>
      <select aria-label={resolve_label('dislike_field')} onChange={(event) => choose_field(event.currentTarget.value)}>
        <For each={CUSTOM_DISLIKE_FIELD_NAMES}>{(field_name) => <option value={field_name}>{resolve_label(FIELD_LABEL_KEYS[field_name])}</option>}</For>
      </select>
      <ChoiceRow choices={STRENGTH_CHOICES} selected={draft().strength} on_choose={(picked) => change_draft({ strength: picked })} />
      <Switch>
        <Match when={field_kind() === CONDITION_KIND_SET}>
          <SetPart draft={draft()} on_change={change_draft} options={props.value_options(draft().field_name)} />
        </Match>
        <Match when={field_kind() === CONDITION_KIND_NUMBER}>
          <NumberPart draft={draft()} on_change={change_draft} />
        </Match>
        <Match when={field_kind() === CONDITION_KIND_SWITCH}>
          <SwitchPart draft={draft()} on_change={change_draft} />
        </Match>
      </Switch>
      <button type="button" class={CUSTOM_DISLIKES_SCREEN_CLASS_NAMES.add} disabled={build_custom_dislike(draft()) === null} onClick={save_draft}>
        {resolve_label('add_dislike')}
      </button>
    </fieldset>
  );
}
