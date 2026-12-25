import { createSignal, flush } from 'solid-js';
import { describe, expect, test } from 'vitest';
import { resolve_label } from '../../../kernel';
import { read_from_mounted_view } from '../../../kernel/view/mounted_view_test_support';
import type { custom_dislike_record } from '../core/custom_dislike_record';
import { CustomDislikesScreen } from './custom_dislikes_screen';
import { CUSTOM_DISLIKES_SCREEN_CLASS_NAMES } from './custom_dislikes_screen_constants';

const DISLIKES: readonly custom_dislike_record[] = [
  { field_name: 'licensed', strength: 'mild', condition: { condition_kind: 'switch', state: 'no' } },
  {
    field_name: 'episodes',
    strength: 'strong',
    condition: { condition_kind: 'number_range', range: { lower_edge: 1, upper_edge: 12, mode: 'outside', is_exclusive: false }, include_missing: true },
  },
  { field_name: 'genres', strength: 'strong', condition: { condition_kind: 'set', action: 'include', mode: 'any', values: ['Horror', 'Ecchi'] } },
  { field_name: 'format', strength: 'mild', condition: { condition_kind: 'set', action: 'exclude', mode: 'any', values: ['TV'] } },
];

/** Mounts the screen over a list that loses what the screen removes, as the store does. */
function read_screen(read_view: (screen: HTMLElement, removed_fields: readonly string[]) => void, stored_dislikes = DISLIKES): void {
  const [dislikes, set_dislikes] = createSignal(stored_dislikes);
  const removed_fields: string[] = [];
  read_from_mounted_view(
    () => (
      <CustomDislikesScreen
        dislikes={dislikes()}
        value_options={() => []}
        on_save={() => undefined}
        on_remove={(removed_field) => {
          removed_fields.push(removed_field);
          set_dislikes(dislikes().filter((dislike) => dislike.field_name !== removed_field));
        }}
      />
    ),
    (screen) => read_view(screen, removed_fields),
  );
}

function texts_of(screen: HTMLElement, selector: string): string[] {
  return Array.from(screen.querySelectorAll(selector), (element) => element.textContent ?? '');
}

describe('custom dislikes screen', () => {
  test('says so when there is no dislike, which is the default', () => {
    read_screen((screen) => {
      expect(screen.textContent).toContain(resolve_label('custom_dislikes_empty'));
      expect(screen.querySelectorAll('li')).toHaveLength(0);
    }, []);
  });

  test('lists the strong group before the mild one, each in field order with its condition', () => {
    read_screen((screen) => {
      expect(texts_of(screen, 'h3')).toEqual([resolve_label('custom_dislike_strong_group'), resolve_label('custom_dislike_mild_group')]);
      expect(texts_of(screen, `.${CUSTOM_DISLIKES_SCREEN_CLASS_NAMES.field}`)).toEqual(['Episodes', 'Genres', 'Formats', 'Licensed']);
      expect(texts_of(screen, `.${CUSTOM_DISLIKES_SCREEN_CLASS_NAMES.condition}`)).toEqual([
        'From 1 To 12, Outside Range, Include Missing',
        'Horror, Ecchi',
        'None Of: TV',
        'No',
      ]);
    });
  });

  test('removes the dislike whose button is pressed and drops a group that is left empty', () => {
    read_screen((screen, removed_fields) => {
      for (let remaining_mild = 0; remaining_mild < 2; remaining_mild += 1) {
        screen.querySelectorAll<HTMLButtonElement>('li button')[2]!.click();
        flush();
      }
      expect(removed_fields).toEqual(['format', 'licensed']);
      expect(texts_of(screen, 'h3')).toEqual([resolve_label('custom_dislike_strong_group')]);
    });
  });
});
