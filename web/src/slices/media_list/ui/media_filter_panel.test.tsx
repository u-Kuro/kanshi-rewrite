import { describe, expect, test } from 'vitest';
import { resolve_label, type label_key } from '../../../kernel';
import { type_range_edges, toggle_value_box } from '../../../kernel/view/condition_parts_test_support';
import { find_labelled_button, press_labelled_button, read_from_mounted_view } from '../../../kernel/view/mounted_view_test_support';
import { create_default_media_filters } from '../core/media_filter_defaults';
import type { media_filter_record } from '../core/media_filter_record';
import { filters_with, range_choice, set_choice } from '../core/media_filter_subject_test_support';
import { MediaFilterPanel } from './media_filter_panel';
import { USER_STATUS_NOT_ON_LIST } from '../core/media_filter_constants';

interface panel_handle {
  readonly view: HTMLElement;
  readonly applied: readonly media_filter_record[];
  readonly press: (...labels: readonly label_key[]) => void;
}

function use_panel(stored_filters: media_filter_record, act: (panel: panel_handle) => void, offered_values: readonly string[] = ['Action', 'Drama']): void {
  const applied: media_filter_record[] = [];
  read_from_mounted_view(
    () => <MediaFilterPanel filters={stored_filters} value_options={() => offered_values} on_apply={(filters) => applied.push(filters)} />,
    (view) => act({ view, applied, press: (...labels) => labels.forEach((label) => press_labelled_button(view, label)) }),
  );
}

const STORED_FILTERS = filters_with({ genres: set_choice('include', ['Drama']), title: { condition_kind: 'text', needle: 'sky' } });
const LOWEST_EPISODES = 1;
const HIGHEST_EPISODES = 12;

describe('the media filter panel', () => {
  test('applies a changed set, range and switch together', () => {
    use_panel(create_default_media_filters(), ({ view, applied, press }) => {
      press('feature_genres');
      toggle_value_box(view, 0);
      press('feature_genres', 'episodes_field');
      type_range_edges(view, String(LOWEST_EPISODES), String(HIGHEST_EPISODES));
      press('feature_licensed', 'switch_yes', 'filter_apply');
      expect(applied).toStrictEqual([
        filters_with({
          genres: set_choice('include', ['Action']),
          episodes: range_choice('inside', { lower_edge: LOWEST_EPISODES, upper_edge: HIGHEST_EPISODES }),
          licensed: { condition_kind: 'switch', state: 'yes' },
        }),
      ]);
    });
  });

  test('reads the not-on-list user status as Unseen', () => {
    use_panel(
      create_default_media_filters(),
      ({ view, press }) => {
        press('filter_user_status');
        expect(view.textContent).toContain(resolve_label('user_status_unseen'));
      },
      [USER_STATUS_NOT_ON_LIST],
    );
  });

  test('cannot apply a range with one edge and says why', () => {
    use_panel(create_default_media_filters(), ({ view, press }) => {
      press('episodes_field');
      type_range_edges(view, String(LOWEST_EPISODES), '');
      expect(find_labelled_button(view, 'filter_apply').disabled).toBe(true);
      expect(view.querySelector('[role="alert"]')?.textContent).toBe(resolve_label('draft_invalid'));
    });
  });

  test('hands out nothing on Reset, and keeps the title, which it does not edit', () => {
    use_panel(STORED_FILTERS, ({ applied, press }) => {
      press('filter_reset');
      expect(applied).toStrictEqual([]);
      press('filter_apply');
      expect(applied).toStrictEqual([filters_with({ title: STORED_FILTERS.title })]);
    });
  });
});
