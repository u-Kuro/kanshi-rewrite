import { DEFAULT_SORT_DIRECTION, DEFAULT_SORT_KEY } from '../kernel';
import { createMemo, createSignal, For } from 'solid-js';
import { set_category_sort_choice } from '../slices/categories';
import { CategoryHiddenToolbar } from '../slices/categories/ui';
import {
  create_default_media_filters,
  create_media_filter_context,
  create_media_library_view,
  MediaGridWithDetails,
  MediaListControls,
  type media_sort_choice,
} from '../slices/media_list';
import { CategoryFilterControl } from './category_filter_control';
import { resolve_chosen_category } from './chosen_category';
import { MONTH_NUMBER_OFFSET } from './home_constants';
import type { home_data, home_screen_props } from './home_types';
import { create_media_entry_sources } from './media_entry_sources';

export interface home_list_props extends Omit<home_screen_props, 'refresh_airing_window'> {
  /** As last loaded: decides which entries are listed and in what order. */
  readonly data: home_data;
  /** The same with later quiet refreshes laid over it: what the cards and popups read. */
  readonly shown_data: home_data;
  /** Told after each write, so that the owner reads the database again. */
  readonly on_change: () => void;
  /** The owner keeps the chosen category, because the other screens act on it too. */
  readonly chosen_category_id: string;
  readonly on_choose_category: (category_id: string) => void;
}

interface home_choices {
  readonly searched_text: string;
  readonly requested_page_index: number;
}

/** The order of a category whose user has chosen none. */
const DEFAULT_SORT_CHOICE: media_sort_choice = { sort_key: DEFAULT_SORT_KEY, sort_direction: DEFAULT_SORT_DIRECTION };

const FIRST_CHOICES: home_choices = {
  searched_text: '',
  requested_page_index: 0,
};

/** The list of the home screen: what is chosen, the cards that follow from it, and what opens over them. */
export function HomeList(props: home_list_props) {
  const [choices, set_choices] = createSignal<home_choices>(FIRST_CHOICES);
  /** Another category, order or search starts again at the first page. */
  const restart_with = (changes: Partial<home_choices>) => set_choices((current) => ({ ...current, requested_page_index: FIRST_CHOICES.requested_page_index, ...changes }));

  const chosen_category = createMemo(() => resolve_chosen_category(props.data.categories, props.chosen_category_id));
  const sort_choice = createMemo(() => chosen_category().sort_choice ?? DEFAULT_SORT_CHOICE);
  const sources = create_media_entry_sources({
    database: props.database,
    read_data: () => props.shown_data,
    refresh_scheduler: props.refresh_scheduler,
    read_category: chosen_category,
    save_list_change: (change, context) => props.save_list_change(change, context),
    on_change: () => props.on_change(),
  });
  const active_filters = createMemo(() => chosen_category().media_filters ?? create_default_media_filters());
  const list_view = createMemo(() => {
    const today = props.read_now();
    return create_media_library_view(props.data.library.subjects, props.data.library.scores_by_media_id, {
      category_hidden_view: sources.hidden_view(),
      active_filters: active_filters(),
      searched_text: choices().searched_text,
      sort_choice: sort_choice(),
      requested_page_index: choices().requested_page_index,
      clock_context: create_media_filter_context({ year: today.getFullYear(), month: today.getMonth() + MONTH_NUMBER_OFFSET }, props.data.custom_dislikes, {
        subjects: props.data.library.subjects,
        airing_rows: props.data.airing_rows,
        now_ms: today.getTime(),
      }),
    });
  });

  const shown_cards = createMemo(() => list_view().shown_cards.map((card) => sources.find_card(card.media_id) ?? card));

  async function save_sort_choice(chosen_sort: media_sort_choice): Promise<void> {
    await set_category_sort_choice(props.database, chosen_category().category_id, chosen_sort);
    restart_with({});
    props.on_change();
  }

  return (
    <>
      <MediaListControls
        categories={props.data.categories}
        chosen_category_id={chosen_category().category_id}
        sort_choice={sort_choice()}
        searched_text={choices().searched_text}
        shown_page_index={list_view().shown_page_index}
        page_count={list_view().page_count}
        on_choose_category={(category_id) => {
          props.on_choose_category(category_id);
          restart_with({});
        }}
        on_choose_sort={(chosen_sort) => void save_sort_choice(chosen_sort)}
        on_search={(searched_text) => restart_with({ searched_text })}
        on_choose_page={(requested_page_index) => restart_with({ requested_page_index })}
      />
      <CategoryFilterControl
        database={props.database}
        category_id={chosen_category().category_id}
        filters={active_filters()}
        subjects={props.data.library.subjects}
        on_saved={() => {
          restart_with({});
          props.on_change();
        }}
      />
      {/* One toolbar per category, so the Undo of one never shows on another. */}
      <For each={[chosen_category().category_id]}>
        {() => <CategoryHiddenToolbar database={props.database} record={chosen_category()} find_title={sources.find_title} on_change={props.on_change} />}
      </For>
      <MediaGridWithDetails
        cards={shown_cards()}
        view_listener={sources.view_listener}
        find_details={sources.find_details}
        find_footer_facts={sources.find_footer_facts}
        on_hide={sources.on_hide}
        on_show={sources.on_show}
        on_save={sources.on_save}
        trailer_services={props.trailer_services}
      />
    </>
  );
}
