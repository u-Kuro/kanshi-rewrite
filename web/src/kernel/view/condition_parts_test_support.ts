import { flush } from 'solid-js';

const INPUT_EVENT_NAME = 'input';

/** Writes the two edges of the number part under an element. */
export function type_range_edges(parent_element: ParentNode, lower_text: string, upper_text: string): void {
  const edge_texts = [lower_text, upper_text];
  parent_element.querySelectorAll<HTMLInputElement>('input[type="number"]').forEach((edge_box, position) => {
    edge_box.value = edge_texts[position] ?? '';
    edge_box.dispatchEvent(new Event(INPUT_EVENT_NAME, { bubbles: true }));
  });
  flush();
}

/** Ticks or clears the value box at a position of the set part under an element. */
export function toggle_value_box(parent_element: ParentNode, position: number): void {
  parent_element.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[position]?.click();
  flush();
}
