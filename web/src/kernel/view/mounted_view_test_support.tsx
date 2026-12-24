import { render, type JSX } from '@solidjs/web';
import { flush } from 'solid-js';
import { resolve_label } from '../labels/label_lookup';
import type { label_key } from '../labels/label_texts';

export interface mounted_view {
  readonly container_element: HTMLElement;
  readonly dispose: () => void;
}

/** Renders a view into a fresh element of the document. The caller must call dispose, which removes the element again. */
export function mount_view(render_view: () => JSX.Element): mounted_view {
  const container_element = document.createElement('div');
  document.body.append(container_element);
  const dispose_render = render(render_view, container_element);
  return {
    container_element,
    dispose: () => {
      dispose_render();
      container_element.remove();
    },
  };
}

/** Renders a view, reads what the test needs, and removes the element again. */
export function read_from_mounted_view<read_result>(render_view: () => JSX.Element, read_view: (mount_element: HTMLElement) => read_result): read_result {
  const { container_element, dispose } = mount_view(render_view);
  try {
    return read_view(container_element);
  } finally {
    dispose();
  }
}

export function query_labelled_button(parent_element: ParentNode, button_label: label_key): HTMLButtonElement | undefined {
  const label_text = resolve_label(button_label);
  return Array.from(parent_element.querySelectorAll('button')).find((candidate_button) => candidate_button.textContent === label_text);
}

export function find_labelled_button(parent_element: ParentNode, button_label: label_key): HTMLButtonElement {
  const matching_button = query_labelled_button(parent_element, button_label);
  if (matching_button === undefined) {
    throw new Error(`Missing button ${resolve_label(button_label)}`);
  }
  return matching_button;
}

export function press_labelled_button(parent_element: ParentNode, button_label: label_key): void {
  find_labelled_button(parent_element, button_label).click();
  flush();
}
