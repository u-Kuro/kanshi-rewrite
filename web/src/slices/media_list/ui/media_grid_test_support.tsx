import type { media_card_model } from '../core/media_card_model';
import { MediaGrid } from './media_grid';
import { IGNORE_MEDIA_ID } from './media_details_body_test_support';
import { MEDIA_GRID_CLASS_NAMES } from './media_grid_constants';
import { read_from_mounted_view } from './media_ui_test_support';

function read_from_mounted_grid<read_result>(cards: readonly media_card_model[], read_grid: (mount_element: HTMLElement) => read_result): read_result {
  return read_from_mounted_view(() => <MediaGrid cards={cards} on_open={IGNORE_MEDIA_ID} on_open_options={IGNORE_MEDIA_ID} />, read_grid);
}

function list_card_elements(mount_element: HTMLElement): HTMLElement[] {
  return Array.from(mount_element.querySelectorAll<HTMLElement>(`.${MEDIA_GRID_CLASS_NAMES.card}`));
}

export function count_mounted_cards(cards: readonly media_card_model[]): number {
  return read_from_mounted_grid(cards, (mount_element) => list_card_elements(mount_element).length);
}

/** The text of every element with the class, over the whole grid, in document order. */
export function read_mounted_texts(cards: readonly media_card_model[], class_name: string): string[] {
  return read_from_mounted_grid(cards, (mount_element) =>
    Array.from(mount_element.querySelectorAll(`.${class_name}`), (matched_element) => matched_element.textContent ?? ''),
  );
}

/** For each card in order: whether that card holds an element with the class. */
export function flag_mounted_cards_holding(cards: readonly media_card_model[], class_name: string): boolean[] {
  return read_from_mounted_grid(cards, (mount_element) =>
    list_card_elements(mount_element).map((card_element) => card_element.querySelector(`.${class_name}`) !== null),
  );
}
