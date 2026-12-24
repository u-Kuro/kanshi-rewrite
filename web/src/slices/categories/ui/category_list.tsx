import type { add_category_options } from '../browser/categories_store';
import { createEffect, createSignal, For } from 'solid-js';
import { resolve_label } from '../../../kernel';
import { add_category, delete_category, read_category_list, rename_category, reorder_categories } from '../browser/categories_store';
import { can_move_category, moved_category_ids } from '../core/category_order';
import { CATEGORY_MOVE_DIRECTIONS } from '../core/category_order_constants';
import type { category_move_direction } from '../core/category_order_constants';
import type { category_record } from '../core/category_record';
import { CategoryListRow } from './category_list_row';
import { CATEGORY_LIST_CLASS_NAMES } from './category_list_constants';
import { CategoryNameInput } from './category_name_input';
import type { category_row_reorder } from './category_row_reorder';
import { usable_category_name } from './usable_category_name';

export interface category_list_props {
  readonly database: IDBDatabase;
  /** Supplies the id of each new category: the app passes a random id, tests pass a fixed one. */
  readonly create_category_id: () => string;
}

export function CategoryList(props: category_list_props) {
  const [category_records, set_category_records] = createSignal<readonly category_record[]>([]);
  const [new_category_name, set_new_category_name] = createSignal('');
  const [reordering_category_id, set_reordering_category_id] = createSignal<string | undefined>(undefined);

  async function reload_category_records(): Promise<void> {
    set_category_records(await read_category_list(props.database));
  }

  function add_category_at_end(category_name: string, copied_fields: Omit<add_category_options, 'database' | 'category_id' | 'name'> = {}): Promise<category_record> {
    return add_category({ ...copied_fields, database: props.database, category_id: props.create_category_id(), name: category_name });
  }

  async function create_category_from_input(): Promise<void> {
    const usable_name = usable_category_name(new_category_name());
    if (usable_name === undefined) {
      return;
    }
    await add_category_at_end(usable_name);
    set_new_category_name('');
    await reload_category_records();
  }

  /** The source is read again so a copy takes the hidden list as stored now, not as the list last showed it. */
  async function copy_category_with_hidden_media(source_category_id: string): Promise<void> {
    const stored_records = await read_category_list(props.database);
    const source_record = stored_records.find((candidate_record) => candidate_record.category_id === source_category_id);
    if (source_record !== undefined) {
      const { hidden_media_ids, hidden_media_mode, media_filters, sort_choice } = source_record;
      await add_category_at_end(`${source_record.name} ${resolve_label('copy_category')}`, { hidden_media_ids, hidden_media_mode, media_filters, sort_choice });
    }
    await reload_category_records();
  }

  async function rename_category_and_reload(category_id: string, new_name: string): Promise<void> {
    await rename_category(props.database, category_id, new_name);
    await reload_category_records();
  }

  async function delete_category_and_reload(category_id: string): Promise<void> {
    await delete_category(props.database, category_id);
    await reload_category_records();
  }

  function listed_category_ids(): readonly string[] {
    return category_records().map((listed_record) => listed_record.category_id);
  }

  function can_move_listed_category(category_id: string, direction: category_move_direction): boolean {
    return can_move_category({ ordered_category_ids: listed_category_ids(), category_id, direction });
  }

  /** The stored order changes first and the list is read back, so what shows is what a re-read finds. */
  async function move_category_in_list(category_id: string, direction: category_move_direction): Promise<void> {
    await reorder_categories(props.database, moved_category_ids({ ordered_category_ids: listed_category_ids(), category_id, direction }));
    await reload_category_records();
  }

  function describe_reorder(record: category_record): category_row_reorder {
    const category_id = record.category_id;
    return {
      is_active: reordering_category_id() === category_id,
      can_move_earlier: can_move_listed_category(category_id, CATEGORY_MOVE_DIRECTIONS.earlier),
      can_move_later: can_move_listed_category(category_id, CATEGORY_MOVE_DIRECTIONS.later),
      on_start: () => {
        set_reordering_category_id(category_id);
      },
      on_finish: () => {
        set_reordering_category_id(undefined);
      },
      on_move: (direction) => move_category_in_list(category_id, direction),
    };
  }

  createEffect(
    () => props.database,
    () => {
      void reload_category_records();
    },
  );

  return (
    <section class={CATEGORY_LIST_CLASS_NAMES.list}>
      <h2>{resolve_label('categories')}</h2>
      <ul>
        <For each={category_records()}>
          {(record) => (
            <CategoryListRow
              record={record}
              reorder={describe_reorder(record)}
              on_rename_category={rename_category_and_reload}
              on_copy_category={copy_category_with_hidden_media}
              on_delete_category={delete_category_and_reload}
            />
          )}
        </For>
      </ul>
      <form
        class={CATEGORY_LIST_CLASS_NAMES.create_form}
        onSubmit={(submit_event) => {
          submit_event.preventDefault();
          void create_category_from_input();
        }}
      >
        <CategoryNameInput
          value={new_category_name()}
          on_value_change={(typed_name) => {
            set_new_category_name(typed_name);
          }}
        />
        <button type="submit">{resolve_label('create_category')}</button>
      </form>
    </section>
  );
}
