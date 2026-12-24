import 'fake-indexeddb/auto';
import * as valibot from 'valibot';
import { describe, expect } from 'vitest';
import { ALGORITHM_FEATURE_GROUPS } from '../core/algorithm_feature_groups';
import { list_included_algorithm_features } from '../core/algorithm_feature_selection';
import { ALGORITHM_FEATURE_NAMES } from '../core/algorithm_features';
import { read_excluded_algorithm_features, set_algorithm_features_excluded } from './algorithm_filter_store';
import {
  CORRUPT_FILTER_RECORDS,
  DOUBLED_GENRES,
  EXCLUSION_REPLACEMENT_OUTCOMES,
  exclusion_records_of,
  expect_excluded_features,
  expect_exclusion_replacement_refused,
  FEATURES_EXCLUDED,
  FEATURES_INCLUDED,
  filter_database_cases,
  filter_database_test,
  GENRES_AND_TAGS,
  GENRES_ONLY,
  NEVER_EXCLUDED_ONLY,
  NO_EXCLUDED_FEATURES,
  put_raw_filter_record,
  read_filter_through_transaction,
  REFUSED_CHANGES,
  REFUSED_EXCLUSION_REPLACEMENTS,
  replace_filter_through_transaction,
  SORTED_EXCLUDED_FEATURES,
  SORTED_LENGTH_FEATURES,
  TAGS_ONLY,
  UNSORTED_EXCLUDED_FEATURES,
} from './algorithm_filter_store_test_support';

describe('algorithm filter storage', () => {
  filter_database_test('starts with nothing excluded, so every feature is included', async (filter_database) => {
    await expect_excluded_features(filter_database, NO_EXCLUDED_FEATURES);
    expect(list_included_algorithm_features(await read_excluded_algorithm_features(filter_database))).toEqual(ALGORITHM_FEATURE_NAMES);
  });

  filter_database_test('reads the excluded features in feature name order', async (filter_database) => {
    await set_algorithm_features_excluded(filter_database, UNSORTED_EXCLUDED_FEATURES, FEATURES_EXCLUDED);
    await expect_excluded_features(filter_database, SORTED_EXCLUDED_FEATURES);
  });

  filter_database_test('keeps one record when a feature is named twice', async (filter_database) => {
    await set_algorithm_features_excluded(filter_database, DOUBLED_GENRES, FEATURES_EXCLUDED);
    await expect_excluded_features(filter_database, GENRES_ONLY);
  });

  filter_database_test('includes a feature again by removing its record and ignores one that was never excluded', async (filter_database) => {
    await set_algorithm_features_excluded(filter_database, GENRES_AND_TAGS, FEATURES_EXCLUDED);
    await set_algorithm_features_excluded(filter_database, GENRES_ONLY, FEATURES_INCLUDED);
    await set_algorithm_features_excluded(filter_database, NEVER_EXCLUDED_ONLY, FEATURES_INCLUDED);
    await expect_excluded_features(filter_database, TAGS_ONLY);
  });

  filter_database_test('excludes and includes a whole group in one write', async (filter_database) => {
    await set_algorithm_features_excluded(filter_database, ALGORITHM_FEATURE_GROUPS.length, FEATURES_EXCLUDED);
    await expect_excluded_features(filter_database, SORTED_LENGTH_FEATURES);
    await set_algorithm_features_excluded(filter_database, ALGORITHM_FEATURE_GROUPS.length, FEATURES_INCLUDED);
    await expect_excluded_features(filter_database, NO_EXCLUDED_FEATURES);
  });

  filter_database_cases('refuses $label and keeps the stored exclusions', REFUSED_CHANGES, async (filter_database, refused_change) => {
    await set_algorithm_features_excluded(filter_database, GENRES_AND_TAGS, FEATURES_EXCLUDED);
    await expect(set_algorithm_features_excluded(filter_database, refused_change.feature_names, refused_change.is_excluded)).rejects.toThrow();
    await expect_excluded_features(filter_database, GENRES_AND_TAGS);
  });

  filter_database_cases('rejects the read when the stored exclusion is $label', CORRUPT_FILTER_RECORDS, async (filter_database, corrupt_filter) => {
    await set_algorithm_features_excluded(filter_database, GENRES_ONLY, FEATURES_EXCLUDED);
    await put_raw_filter_record(filter_database, corrupt_filter.raw_record);
    await expect(read_excluded_algorithm_features(filter_database)).rejects.toBeInstanceOf(valibot.ValiError);
  });

  filter_database_test('reads the exclusion records inside a caller transaction', async (filter_database) => {
    await set_algorithm_features_excluded(filter_database, SORTED_EXCLUDED_FEATURES, FEATURES_EXCLUDED);
    expect(await read_filter_through_transaction(filter_database)).toEqual(exclusion_records_of(SORTED_EXCLUDED_FEATURES));
  });

  filter_database_cases('replaces the exclusions with $label inside a caller transaction', EXCLUSION_REPLACEMENT_OUTCOMES, async (filter_database, replacement_outcome) => {
    await set_algorithm_features_excluded(filter_database, GENRES_AND_TAGS, FEATURES_EXCLUDED);
    await replace_filter_through_transaction(filter_database, replacement_outcome.replacement);
    await expect_excluded_features(filter_database, replacement_outcome.expected);
  });

  filter_database_cases('rejects the in-transaction read when the stored exclusion is $label', CORRUPT_FILTER_RECORDS, async (filter_database, damaged_stored_exclusion) => {
    await put_raw_filter_record(filter_database, damaged_stored_exclusion.raw_record);
    await expect(read_filter_through_transaction(filter_database)).rejects.toThrow();
  });

  filter_database_cases('keeps the exclusions when the replacement has $label', REFUSED_EXCLUSION_REPLACEMENTS, async (filter_database, refused_replacement) => {
    await expect_exclusion_replacement_refused(filter_database, refused_replacement);
  });
});
