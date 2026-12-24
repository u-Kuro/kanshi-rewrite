import type { JSX } from '@solidjs/web';
import { flush } from 'solid-js';
import { expect, it, vi } from 'vitest';
import { find_labelled_button, mount_view, press_labelled_button } from '../../../kernel/view/mounted_view_test_support';
import type { label_key } from '../../../kernel';
import { open_seeded_database } from '../browser/categories_store_test_support';
import { read_category_list } from '../browser/categories_store';
import { CategoryList } from './category_list';
import { CATEGORY_LIST_CLASS_NAMES } from './category_list_constants';

export const CREATED_CATEGORY_ID = 'category_created_in_test';

export interface mounted_category_list {
  readonly database: IDBDatabase;
  readonly container_element: HTMLElement;
}

async function mount_category_view(render_view: (database: IDBDatabase) => JSX.Element): Promise<mounted_category_list & { readonly dispose: () => void }> {
  const database = await open_seeded_database();
  return { database, ...mount_view(() => render_view(database)) };
}

/** One test that renders a view over a database holding the three seeded categories and cleans up afterwards. */
export function category_view_test(
  test_title: string,
  render_view: (database: IDBDatabase) => JSX.Element,
  body: (mounted: mounted_category_list) => Promise<void>,
): void {
  it(test_title, async () => {
    const { dispose, ...mounted } = await mount_category_view(render_view);
    try {
      await body(mounted);
    } finally {
      dispose();
    }
  });
}

/** One test that renders the category list over a database holding the three seeded categories and cleans up afterwards. */
export function category_list_test(test_title: string, body: (mounted: mounted_category_list) => Promise<void>): void {
  category_view_test(test_title, (database) => <CategoryList database={database} create_category_id={() => CREATED_CATEGORY_ID} />, body);
}

export function read_listed_names(container_element: HTMLElement): string[] {
  const name_elements = container_element.querySelectorAll(`.${CATEGORY_LIST_CLASS_NAMES.list_item_name}`);
  return Array.from(name_elements, (name_element) => name_element.textContent ?? '');
}

export async function expect_listed_names(container_element: HTMLElement, expected_names: readonly string[]): Promise<void> {
  await vi.waitFor(() => {
    expect(read_listed_names(container_element)).toEqual(expected_names);
  });
}

export function list_item_at(container_element: HTMLElement, list_position: number): HTMLElement {
  const list_item = container_element.querySelectorAll(`.${CATEGORY_LIST_CLASS_NAMES.list_item}`)[list_position];
  if (!(list_item instanceof HTMLElement)) {
    throw new Error(`Missing list item at position ${String(list_position)}`);
  }
  return list_item;
}

export function find_name_input(parent_element: ParentNode): HTMLInputElement {
  const name_input = parent_element.querySelector(`.${CATEGORY_LIST_CLASS_NAMES.name_input}`);
  if (!(name_input instanceof HTMLInputElement)) {
    throw new Error('Missing name input');
  }
  return name_input;
}

export function find_create_form_input(container_element: HTMLElement): HTMLInputElement {
  const create_form = container_element.querySelector(`.${CATEGORY_LIST_CLASS_NAMES.create_form}`);
  if (create_form === null) {
    throw new Error('Missing create form');
  }
  return find_name_input(create_form);
}

export function type_into(name_input: HTMLInputElement, typed_text: string): void {
  name_input.value = typed_text;
  name_input.dispatchEvent(new Event('input', { bubbles: true }));
  flush();
}

export { find_labelled_button, press_labelled_button };

export async function read_category_id_at(database: IDBDatabase, list_position: number): Promise<string> {
  const stored_record = (await read_category_list(database))[list_position];
  if (stored_record === undefined) {
    throw new Error(`Missing stored category at position ${String(list_position)}`);
  }
  return stored_record.category_id;
}

/** Presses Delete and then Confirm on one listed category. */
export function delete_listed_category(container_element: HTMLElement, list_position: number): void {
  press_labelled_button(list_item_at(container_element, list_position), 'delete_category');
  press_labelled_button(list_item_at(container_element, list_position), 'confirm_action');
}

export async function expect_alert_text(container_element: HTMLElement, expected_text: string): Promise<void> {
  await vi.waitFor(() => {
    expect(container_element.querySelector('[role="alert"]')?.textContent).toBe(expected_text);
  });
}

export async function read_stored_names(database: IDBDatabase): Promise<string[]> {
  return (await read_category_list(database)).map((stored_record) => stored_record.name);
}

/** Presses Reorder on one listed category and then one of its move buttons. */
export function press_reorder_then_move(container_element: HTMLElement, list_position: number, move_label: label_key): void {
  press_labelled_button(list_item_at(container_element, list_position), 'reorder_categories');
  press_labelled_button(list_item_at(container_element, list_position), move_label);
}
