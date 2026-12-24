import 'fake-indexeddb/auto';
import { describe, expect } from 'vitest';
import { expect_category_names, expect_hidden_media_lists, SEEDED_CATEGORY_NAMES, seeded_database_test } from './categories_store_test_support';
import {
  CATEGORY_REPLACEMENT_OUTCOMES,
  CORRUPT_STORED_CATEGORIES,
  expect_category_replacement_refused,
  put_raw_category,
  read_categories_through_transaction,
  REFUSED_CATEGORY_REPLACEMENTS,
  replace_categories_through_transaction,
  seeded_database_cases,
} from './categories_transaction_test_support';

describe('categories storage inside a caller transaction', () => {
  seeded_database_test('reads the stored categories inside a caller transaction', async (categories_database) => {
    const transaction_categories = await read_categories_through_transaction(categories_database);
    expect(transaction_categories.map((transaction_category) => transaction_category.name)).toEqual(SEEDED_CATEGORY_NAMES);
  });

  seeded_database_cases(
    'replaces the categories with $label inside a caller transaction',
    CATEGORY_REPLACEMENT_OUTCOMES,
    async (categories_database, replacement_outcome) => {
      await replace_categories_through_transaction(categories_database, replacement_outcome.replacement);
      await expect_category_names(categories_database, replacement_outcome.expected_names);
      await expect_hidden_media_lists(categories_database, replacement_outcome.expected_hidden_lists);
    },
  );

  seeded_database_cases('rejects the in-transaction read when a stored category is $label', CORRUPT_STORED_CATEGORIES, async (categories_database, damaged_stored) => {
    await put_raw_category(categories_database, damaged_stored.raw_category);
    await expect(read_categories_through_transaction(categories_database)).rejects.toThrow();
  });

  seeded_database_cases(
    'keeps the stored categories when the replacement has $label',
    REFUSED_CATEGORY_REPLACEMENTS,
    async (categories_database, refused_replacement) => {
      await expect_category_replacement_refused(categories_database, refused_replacement.attempt);
    },
  );
});
