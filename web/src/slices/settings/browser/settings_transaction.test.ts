import 'fake-indexeddb/auto';
import { describe } from 'vitest';
import { COLOR_SCHEME_VALUES } from '../core/color_scheme_entry';
import { put_raw_setting, save_test_color_scheme } from './settings_store_test_support';
import {
  expect_settings_read,
  expect_settings_replacement_refused,
  expect_settings_state,
  IGNORED_STORED_SETTINGS,
  NO_SETTINGS_ENTRIES,
  REFUSED_SETTINGS_REPLACEMENTS,
  replace_settings_through_transaction,
  SAVED_DARK_ENTRIES,
  SETTINGS_REPLACEMENT_OUTCOMES,
  settings_fixture_cases,
} from './settings_transaction_test_support';

describe('settings storage inside a caller transaction', () => {
  settings_fixture_cases('reads $label', [{ label: 'nothing from an empty store' }], async (fixture) => {
    await expect_settings_read(fixture, NO_SETTINGS_ENTRIES);
  });

  settings_fixture_cases('reads $label', [{ label: 'the saved color scheme in a caller transaction' }], async (fixture) => {
    await save_test_color_scheme(fixture, COLOR_SCHEME_VALUES.dark);
    await expect_settings_read(fixture, SAVED_DARK_ENTRIES);
  });

  settings_fixture_cases(
    'leaves out a stored setting with $label when reading inside a caller transaction',
    IGNORED_STORED_SETTINGS,
    async (fixture, ignored_stored) => {
      await put_raw_setting(fixture.database, ignored_stored.raw_entry_name, ignored_stored.raw_value);
      await expect_settings_read(fixture, NO_SETTINGS_ENTRIES);
    },
  );

  settings_fixture_cases(
    'replaces the settings with $label inside a caller transaction',
    SETTINGS_REPLACEMENT_OUTCOMES,
    async (fixture, replacement_outcome) => {
      await save_test_color_scheme(fixture, COLOR_SCHEME_VALUES.light);
      await replace_settings_through_transaction(fixture.database, replacement_outcome.replacement);
      await expect_settings_state(fixture, replacement_outcome.expected_scheme, replacement_outcome.expected_names);
    },
  );

  settings_fixture_cases(
    'keeps the stored settings when the replacement has $label',
    REFUSED_SETTINGS_REPLACEMENTS,
    async (fixture, refused_replacement) => {
      await expect_settings_replacement_refused(fixture, refused_replacement.attempt);
    },
  );
});
