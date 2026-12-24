import 'fake-indexeddb/auto';
import { expect, describe } from 'vitest';
import { read_custom_dislikes, remove_custom_dislike, save_custom_dislike } from './custom_dislikes_store';
import { CUSTOM_DISLIKE_FIELDS } from '../core/custom_dislike_fields';
import {
  CORRUPT_STORED_RECORDS,
  database_cases,
  DISLIKE_REPLACEMENT_OUTCOMES,
  database_test,
  expect_dislike_replacement_refused,
  expect_stored_records,
  genres_record,
  licensed_record,
  weighted_score_record,
  mild_weighted_score_record,
  NO_RECORDS,
  put_raw_custom_dislike,
  read_dislikes_through_transaction,
  REFUSED_DISLIKE_REPLACEMENTS,
  REJECTED_SAVES,
  replace_dislikes_through_transaction,
  replaced_genres_record,
} from './custom_dislikes_store_test_support';

describe('custom dislikes storage', () => {
  database_test('starts as an empty set', async (database) => {
    await expect_stored_records(database, NO_RECORDS);
  });

  database_test('reads back what was saved in field name order', async (database) => {
    for (const saved_record of [weighted_score_record, genres_record, licensed_record]) {
      await save_custom_dislike(database, saved_record);
    }
    await expect_stored_records(database, [genres_record, licensed_record, weighted_score_record]);
  });

  database_test('replaces the record of the same field', async (database) => {
    await save_custom_dislike(database, genres_record);
    await save_custom_dislike(database, replaced_genres_record);
    await expect_stored_records(database, [replaced_genres_record]);
  });

  // jscpd:ignore-start - different meaning: this test proves each record keeps its own strength, the replacing test proves one record per field
  database_test('keeps the strength of each saved record', async (database) => {
    await save_custom_dislike(database, genres_record);
    await save_custom_dislike(database, mild_weighted_score_record);
    await expect_stored_records(database, [genres_record, mild_weighted_score_record]);
  });
  // jscpd:ignore-end

  database_test('removes one field and ignores a field that was never saved', async (database) => {
    await save_custom_dislike(database, licensed_record);
    await save_custom_dislike(database, genres_record);
    await remove_custom_dislike(database, CUSTOM_DISLIKE_FIELDS.genres);
    await remove_custom_dislike(database, CUSTOM_DISLIKE_FIELDS.genres);
    await expect_stored_records(database, [licensed_record]);
  });

  database_cases('refuses to save $label and writes nothing', REJECTED_SAVES, async (database, rejected_save) => {
    await expect(save_custom_dislike(database, rejected_save.record)).rejects.toThrow();
    await expect_stored_records(database, NO_RECORDS);
  });

  database_cases('rejects the whole read when a stored record is $label', CORRUPT_STORED_RECORDS, async (database, corrupt_stored) => {
    await save_custom_dislike(database, genres_record);
    await put_raw_custom_dislike(database, corrupt_stored.raw_record);
    await expect(read_custom_dislikes(database)).rejects.toBeInstanceOf(Error);
  });

  database_test('reads the stored records inside a caller transaction', async (database) => {
    await save_custom_dislike(database, weighted_score_record);
    await save_custom_dislike(database, licensed_record);
    expect(await read_dislikes_through_transaction(database)).toEqual([licensed_record, weighted_score_record]);
  });

  database_cases('replaces the records with $label inside a caller transaction', DISLIKE_REPLACEMENT_OUTCOMES, async (database, replacement_outcome) => {
    await save_custom_dislike(database, licensed_record);
    await replace_dislikes_through_transaction(database, replacement_outcome.replacement);
    await expect_stored_records(database, replacement_outcome.expected);
  });

  database_cases('rejects the in-transaction read when a stored record is $label', CORRUPT_STORED_RECORDS, async (database, damaged_stored) => {
    await put_raw_custom_dislike(database, damaged_stored.raw_record);
    await expect(read_dislikes_through_transaction(database)).rejects.toThrow();
  });

  database_cases('keeps the stored records when the replacement has $label', REFUSED_DISLIKE_REPLACEMENTS, async (database, refused_replacement) => {
    await expect_dislike_replacement_refused(database, refused_replacement.attempt);
  });
});
