import { render } from '@solidjs/web';
import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SignalCounterProbe } from './signal_counter_probe';

function find_probe_button(container_element: HTMLElement): HTMLButtonElement {
  const probe_button = container_element.querySelector('button.signal_counter_probe');
  if (!(probe_button instanceof HTMLButtonElement)) {
    throw new Error('Missing probe button');
  }
  return probe_button;
}

describe('component test setup probe', () => {
  const container_element = document.createElement('div');
  let dispose_render: () => void = () => undefined;

  beforeEach(() => {
    document.body.append(container_element);
    dispose_render = render(() => <SignalCounterProbe />, container_element);
  });

  afterEach(() => {
    dispose_render();
    container_element.remove();
  });

  it('renders the initial signal value', () => {
    expect(find_probe_button(container_element).textContent).toBe('0');
  });

  it('updates the text when the signal changes', () => {
    find_probe_button(container_element).click();
    flush();
    expect(find_probe_button(container_element).textContent).toBe('1');
  });
});
