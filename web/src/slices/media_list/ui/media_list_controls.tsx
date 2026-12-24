import { For } from 'solid-js';
import { resolve_label, type label_key, SORT_DIRECTION_ASCENDING, SORT_DIRECTION_DESCENDING, SORT_KEYS } from '../../../kernel';
import { LabelledButton } from '../../../kernel/view/labelled_button';
import type { media_sort_key } from '../core/media_sort_chains';
import type { media_sort_choice, media_sort_direction } from '../core/media_sort_compare';

const LABEL_BY_SORT_KEY: Readonly<Record<media_sort_key, label_key>> = {
  adjusted_score: 'sort_adjusted_score',
  score: 'score_field',
  weighted_score: 'feature_weighted_score',
  user_score: 'sort_user_score',
  popularity: 'feature_popularity',
  trending: 'sort_trending',
  favourites: 'feature_favourites',
  date_updated: 'sort_date_updated',
  date_added: 'sort_date_added',
  date: 'sort_date',
};

const DIRECTION_TURNS: Readonly<Record<media_sort_direction, { readonly shown_label: label_key; readonly turned_direction: media_sort_direction }>> = {
  [SORT_DIRECTION_DESCENDING]: { shown_label: 'sort_descending', turned_direction: SORT_DIRECTION_ASCENDING },
  [SORT_DIRECTION_ASCENDING]: { shown_label: 'sort_ascending', turned_direction: SORT_DIRECTION_DESCENDING },
};

/** Pages are counted from 0 and shown from 1. */
const PAGE_STEP = 1;

interface select_choice {
  readonly value: string;
  readonly text: string;
}

interface choice_select_props {
  readonly label: label_key;
  readonly choices: readonly select_choice[];
  readonly selected_value: string;
  readonly on_choose: (value: string) => void;
}

function ChoiceSelect(props: choice_select_props) {
  return (
    <select aria-label={resolve_label(props.label)} onChange={(event) => props.on_choose(event.currentTarget.value)}>
      <For each={props.choices}>
        {(choice) => (
          <option value={choice.value} selected={choice.value === props.selected_value}>
            {choice.text}
          </option>
        )}
      </For>
    </select>
  );
}

export interface listed_category {
  readonly category_id: string;
  readonly name: string;
}

export interface media_list_controls_props {
  readonly categories: readonly listed_category[];
  readonly chosen_category_id: string;
  readonly sort_choice: media_sort_choice;
  readonly searched_text: string;
  /** Counted from 0, as in the list view. */
  readonly shown_page_index: number;
  readonly page_count: number;
  readonly on_choose_category: (category_id: string) => void;
  readonly on_choose_sort: (sort_choice: media_sort_choice) => void;
  readonly on_search: (searched_text: string) => void;
  readonly on_choose_page: (page_index: number) => void;
}

/** What one list is chosen by: its category, order, searched title and page. The owner holds every value. */
export function MediaListControls(props: media_list_controls_props) {
  const category_choices = () => props.categories.map((category) => ({ value: category.category_id, text: category.name }));
  const sort_key_choices = SORT_KEYS.map((sort_key) => ({ value: sort_key, text: resolve_label(LABEL_BY_SORT_KEY[sort_key]) }));
  const direction_turn = () => DIRECTION_TURNS[props.sort_choice.sort_direction];
  const choose_sort_key = (chosen_value: string) => {
    const sort_key = SORT_KEYS.find((offered_key) => offered_key === chosen_value);
    if (sort_key !== undefined) {
      props.on_choose_sort({ ...props.sort_choice, sort_key });
    }
  };

  return (
    <div>
      <ChoiceSelect label="categories" choices={category_choices()} selected_value={props.chosen_category_id} on_choose={(category_id) => props.on_choose_category(category_id)} />
      <ChoiceSelect label="sort_by" choices={sort_key_choices} selected_value={props.sort_choice.sort_key} on_choose={choose_sort_key} />
      <LabelledButton label={direction_turn().shown_label} on_press={() => props.on_choose_sort({ ...props.sort_choice, sort_direction: direction_turn().turned_direction })} />
      <input type="search" aria-label={resolve_label('search_titles')} value={props.searched_text} onInput={(event) => props.on_search(event.currentTarget.value)} />
      <LabelledButton label="previous_page" is_disabled={props.shown_page_index < PAGE_STEP} on_press={() => props.on_choose_page(props.shown_page_index - PAGE_STEP)} />
      <output>
        {props.shown_page_index + PAGE_STEP} / {Math.max(props.page_count, PAGE_STEP)}
      </output>
      <LabelledButton label="next_page" is_disabled={props.shown_page_index + PAGE_STEP >= props.page_count} on_press={() => props.on_choose_page(props.shown_page_index + PAGE_STEP)} />
    </div>
  );
}
