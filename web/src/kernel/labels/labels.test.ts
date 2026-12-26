import { describe, expect, test } from 'vitest';
import { LABEL_KEYS, resolve_label } from './label_lookup';
import type { label_key } from './label_texts';

const HIDDEN_CONTROL_KEYS = [
  'hidden_filter_hide_hidden',
  'hidden_filter_show_only_hidden',
  'hidden_filter_show_all',
  'unhide_all_in_category',
  'unhide_everything',
  'hidden_list_view',
] as const satisfies readonly label_key[];

function group_keys_by_text(label_keys: readonly label_key[]): ReadonlyMap<string, readonly label_key[]> {
  const keys_by_text = new Map<string, label_key[]>();
  for (const label_key of label_keys) {
    const label_text = resolve_label(label_key);
    keys_by_text.set(label_text, [...(keys_by_text.get(label_text) ?? []), label_key]);
  }
  return keys_by_text;
}

/** The strong custom dislike group reads like the disliked affinity kind. */
const KEYS_REPEATING_A_TEXT_ON_PURPOSE: readonly string[] = ['custom_dislike_strong_group'];

describe('labels', () => {
  test('label keys are unique', () => {
    expect(new Set(LABEL_KEYS).size).toBe(LABEL_KEYS.length);
  });

  test('every key resolves to a non-empty text without surrounding spaces', () => {
    const unresolved_keys = LABEL_KEYS.filter((label_key) => {
      const label_text = resolve_label(label_key);
      return label_text === '' || label_text !== label_text.trim();
    });
    expect(unresolved_keys).toEqual([]);
  });

  test('no two keys share one text', () => {
    const separately_labelled_keys = LABEL_KEYS.filter((label_key) => !KEYS_REPEATING_A_TEXT_ON_PURPOSE.includes(label_key));
    const shared_texts = [...group_keys_by_text(separately_labelled_keys)].filter(([, label_keys]) => label_keys.length > 1);
    expect(shared_texts).toEqual([]);
  });

  test('the three hidden filter modes, Unhide All, Unhide Everything and the hidden list each have their own label', () => {
    expect(group_keys_by_text(HIDDEN_CONTROL_KEYS).size).toBe(HIDDEN_CONTROL_KEYS.length);
  });
});
