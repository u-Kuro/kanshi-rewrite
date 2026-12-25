import { flush } from 'solid-js';
import { describe, expect, test } from 'vitest';
import { resolve_label } from '../../../kernel';
import type { label_key } from '../../../kernel';
import { read_from_mounted_view } from '../../../kernel/view/mounted_view_test_support';
import type { custom_dislike_record } from '../core/custom_dislike_record';
import { CustomDislikeEditor } from './custom_dislike_editor';
import { CUSTOM_DISLIKES_SCREEN_CLASS_NAMES } from './custom_dislikes_screen_constants';
import { toggle_value_box, type_range_edges } from '../../../kernel/view/condition_parts_test_support';

interface editor_handle {
  readonly saved: readonly custom_dislike_record[];
  readonly press: (label: label_key) => void;
  readonly pick_field: (field_name: string) => void;
  readonly type_edges: (lower_text: string, upper_text: string) => void;
  readonly check_value: (position: number) => void;
  readonly can_add: () => boolean;
}

function use_editor(act: (editor: editor_handle) => void): void {
  const saved: custom_dislike_record[] = [];
  read_from_mounted_view(
    () => <CustomDislikeEditor value_options={() => ['Horror', 'Ecchi']} on_save={(record) => saved.push(record)} />,
    (view) => {
      const button_of = (label: label_key) =>
        Array.from(view.querySelectorAll('button')).find((button) => button.textContent === resolve_label(label))!;
      act({
        saved,
        press: (label) => {
          button_of(label).click();
          flush();
        },
        pick_field: (field_name) => {
          const picker = view.querySelector('select')!;
          picker.value = field_name;
          picker.dispatchEvent(new Event('change', { bubbles: true }));
          flush();
        },
        type_edges: (lower_text, upper_text) => type_range_edges(view, lower_text, upper_text),
        check_value: (position) => toggle_value_box(view, position),
        can_add: () => !view.querySelector<HTMLButtonElement>(`.${CUSTOM_DISLIKES_SCREEN_CLASS_NAMES.add}`)!.disabled,
      });
    },
  );
}

describe('custom dislike editor', () => {
  test('saves a set dislike once a value is chosen', () => {
    use_editor((editor) => {
      editor.pick_field('genres');
      expect(editor.can_add()).toBe(false);
      editor.check_value(1);
      editor.press('condition_none_of');
      editor.press('add_dislike');
      expect(editor.saved).toEqual([
        { field_name: 'genres', strength: 'strong', condition: { condition_kind: 'set', action: 'exclude', mode: 'any', values: ['Ecchi'] } },
      ]);
      expect(editor.can_add()).toBe(false);
    });
  });

  test('refuses a missing or reversed range and saves an outer range', () => {
    use_editor((editor) => {
      editor.pick_field('episodes');
      editor.type_edges('12', '');
      expect(editor.can_add()).toBe(false);
      editor.type_edges('12', '1');
      expect(editor.can_add()).toBe(false);
      editor.type_edges('1', '12');
      editor.press('range_outside');
      editor.press('include_missing');
      editor.press('custom_dislike_mild_group');
      editor.press('add_dislike');
      expect(editor.saved).toEqual([
        {
          field_name: 'episodes',
          strength: 'mild',
          condition: { condition_kind: 'number_range', range: { lower_edge: 1, upper_edge: 12, mode: 'outside', is_exclusive: false }, include_missing: true },
        },
      ]);
    });
  });

  test('saves a switch dislike and pressing the pressed state again clears it', () => {
    use_editor((editor) => {
      editor.pick_field('licensed');
      editor.press('switch_no');
      editor.press('switch_no');
      expect(editor.can_add()).toBe(false);
      editor.press('switch_yes');
      editor.press('add_dislike');
      expect(editor.saved).toEqual([{ field_name: 'licensed', strength: 'strong', condition: { condition_kind: 'switch', state: 'yes' } }]);
    });
  });
});
