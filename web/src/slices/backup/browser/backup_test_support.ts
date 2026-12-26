import * as valibot from 'valibot';
import type { backup_release_identity } from '../core/backup_lines';
import type { backup_snapshot } from '../core/backup_snapshot';
import { CONDITION_KIND_NUMBER, release_label_schema, release_number_schema, request_result, split_utf8_lines, DEFAULT_HIDDEN_MEDIA_MODE, create_default_media_filters, create_off_text_condition, SORT_DIRECTION_ASCENDING, SORT_KEY_POPULARITY } from '../../../kernel';
import { ALGORITHM_FEATURES, filter_record_of, create_algorithm_filter_stores } from '../../algorithm_filter';
import { create_categories_stores } from '../../categories';
import { CUSTOM_DISLIKE_FIELDS, CUSTOM_DISLIKE_STRENGTH, create_custom_dislikes_stores } from '../../custom_dislikes';
import type { custom_dislike_record } from '../../custom_dislikes';
import { COLOR_SCHEME_ENTRY, COLOR_SCHEME_VALUES, create_settings_stores } from '../../settings';
import { UNRANGED_NUMBER_CONDITION } from '../core/backup_condition_test_support';

const TEST_RELEASE_NUMBER = 202612191200;
const FIRST_HIDDEN_MEDIA_ID = 1;
const SECOND_HIDDEN_MEDIA_ID = 9;

export const TEST_RELEASE_IDENTITY: backup_release_identity = {
  release_label: valibot.parse(release_label_schema, '2026.12.19.12.00'),
  written_by_release_number: valibot.parse(release_number_schema, TEST_RELEASE_NUMBER),
};

const SEEDED_MEDIA_FILTERS = { ...create_default_media_filters(), title: { ...create_off_text_condition(), needle: 'frontier' } };
const SEEDED_SORT_CHOICE = { sort_key: SORT_KEY_POPULARITY, sort_direction: SORT_DIRECTION_ASCENDING } as const;

export const SEEDED_CATEGORIES: backup_snapshot['categories'] = [
  { category_id: 'seed_shelf_first', name: 'First shelf', position: 0, media_filters: SEEDED_MEDIA_FILTERS, sort_choice: SEEDED_SORT_CHOICE, hidden_media_ids: [FIRST_HIDDEN_MEDIA_ID, SECOND_HIDDEN_MEDIA_ID], hidden_media_mode: DEFAULT_HIDDEN_MEDIA_MODE },
  { category_id: 'seed_shelf_second', name: 'Second shelf', position: 1, hidden_media_ids: [], hidden_media_mode: DEFAULT_HIDDEN_MEDIA_MODE },
];
export const SEEDED_CUSTOM_DISLIKES: readonly custom_dislike_record[] = [
  // jscpd:ignore-start - different meaning: each row is its own backup fixture record
  { field_name: CUSTOM_DISLIKE_FIELDS.episodes, strength: CUSTOM_DISLIKE_STRENGTH.strong, condition: UNRANGED_NUMBER_CONDITION },
  { field_name: CUSTOM_DISLIKE_FIELDS.weighted_score, strength: CUSTOM_DISLIKE_STRENGTH.strong, condition: { condition_kind: CONDITION_KIND_NUMBER, range: null, include_missing: false } },
  // jscpd:ignore-end
];
export const SEEDED_FEATURE_SELECTIONS: backup_snapshot['feature_selections'] = [filter_record_of(ALGORITHM_FEATURES.popularity, true), filter_record_of(ALGORITHM_FEATURES.weighted_score, true)];
export const SEEDED_SETTINGS: backup_snapshot['settings'] = [{ entry_name: COLOR_SCHEME_ENTRY.entry_name, value: COLOR_SCHEME_VALUES.dark }];

/** Everything the seeded stores hold, as one snapshot. The export and restore tests both start from it. */
export const SEEDED_SNAPSHOT: backup_snapshot = {
  categories: SEEDED_CATEGORIES,
  custom_dislikes: SEEDED_CUSTOM_DISLIKES,
  feature_selections: SEEDED_FEATURE_SELECTIONS,
  settings: SEEDED_SETTINGS,
};

export function open_backup_test_database(): Promise<IDBDatabase> {
  const open_request = indexedDB.open(crypto.randomUUID());
  open_request.onupgradeneeded = () => {
    create_categories_stores(open_request.result);
    create_custom_dislikes_stores(open_request.result);
    create_algorithm_filter_stores(open_request.result);
    create_settings_stores(open_request.result);
  };
  return request_result(open_request);
}

export function as_utf8_lines(plain_lines: Iterable<string>): AsyncIterable<string> {
  return split_utf8_lines([new TextEncoder().encode([...plain_lines].join('\n'))]);
}
