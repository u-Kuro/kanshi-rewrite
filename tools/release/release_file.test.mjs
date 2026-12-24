import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import operating_system from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { write_next_release_record } from './release_file.mjs';

const RECORD_FILE_NAME = 'release.json';
const TEMPORARY_SUFFIX = '.tmp';
const TEXT_ENCODING = 'utf8';
const DIRECTORY_PREFIX = 'kanshi-release-';
const FIRST_RECORD_TEXT = '{"release_label":"2026.12.18.12.45","release_number":1}\n';
const SECOND_RECORD_TEXT = '{"release_label":"2027.01.02.03.04","release_number":2}\n';
const THIRD_RECORD_TEXT = '{"release_label":"2027.01.02.03.05","release_number":3}\n';
const EXTRA_KEY_TEXT = '{"release_label":"2026.12.18.12.45","release_number":1,"channel":"beta"}\n';
const NOT_JSON_TEXT = 'not json';
const STALE_TEXT = 'half written by a crashed run';
const FIRST_DATE = new Date(2027, 0, 2, 3, 4);
const SECOND_DATE = new Date(2027, 0, 2, 3, 5);

describe('write_next_release_record', () => {
  let work_directory = '';
  const record_path = () => path.join(work_directory, RECORD_FILE_NAME);
  const temporary_path = () => `${record_path()}${TEMPORARY_SUFFIX}`;
  const read_record_file = () => readFileSync(record_path(), TEXT_ENCODING);

  beforeEach(() => {
    work_directory = mkdtempSync(path.join(operating_system.tmpdir(), DIRECTORY_PREFIX));
  });

  afterEach(() => {
    rmSync(work_directory, { recursive: true, force: true });
  });

  test('writes the next record with a trailing newline and leaves no temporary file', () => {
    writeFileSync(record_path(), FIRST_RECORD_TEXT);
    write_next_release_record(record_path(), FIRST_DATE);
    assert.equal(read_record_file(), SECOND_RECORD_TEXT);
    assert.equal(existsSync(temporary_path()), false);
  });

  test('two runs in a row count up by one each', () => {
    writeFileSync(record_path(), FIRST_RECORD_TEXT);
    write_next_release_record(record_path(), FIRST_DATE);
    write_next_release_record(record_path(), SECOND_DATE);
    assert.equal(read_record_file(), THIRD_RECORD_TEXT);
  });

  test('a stale temporary file from a crashed run is overwritten', () => {
    writeFileSync(record_path(), FIRST_RECORD_TEXT);
    writeFileSync(temporary_path(), STALE_TEXT);
    write_next_release_record(record_path(), FIRST_DATE);
    assert.equal(read_record_file(), SECOND_RECORD_TEXT);
    assert.equal(existsSync(temporary_path()), false);
  });

  for (const { name, text, expected_error } of [
    { name: 'a file that is not JSON', text: NOT_JSON_TEXT, expected_error: SyntaxError },
    { name: 'a record with an unknown key', text: EXTRA_KEY_TEXT, expected_error: TypeError },
  ]) {
    test(`${name} stays unchanged and no temporary file is left`, () => {
      writeFileSync(record_path(), text);
      assert.throws(() => write_next_release_record(record_path(), FIRST_DATE), expected_error);
      assert.equal(read_record_file(), text);
      assert.equal(existsSync(temporary_path()), false);
    });
  }

  test('a missing record file throws and creates nothing', () => {
    assert.throws(() => write_next_release_record(record_path(), FIRST_DATE), { code: 'ENOENT' });
    assert.equal(existsSync(record_path()), false);
    assert.equal(existsSync(temporary_path()), false);
  });
});
