import * as valibot from 'valibot';
import {
  CONDITION_KIND_NUMBER,
  CONTAINER_FAILURE_REASONS,
  CONTAINER_KIND_BACKUP,
  CONTAINER_KIND_INITIAL_DATA,
  container_format_error,
  release_label_schema,
  release_number_schema,
  split_utf8_lines,
  write_container_lines, DEFAULT_HIDDEN_MEDIA_MODE } from '../../../kernel';
import type { container_manifest_line } from '../../../kernel';
import { ALGORITHM_FEATURES, filter_record_of } from '../../algorithm_filter';
import { CUSTOM_DISLIKE_FIELDS, CUSTOM_DISLIKE_STRENGTH } from '../../custom_dislikes';
import { COLOR_SCHEME_ENTRY, COLOR_SCHEME_VALUES } from '../../settings';
import { backup_import_error, BACKUP_IMPORT_FAILURE_REASONS } from './backup_import_error';
import { validate_backup_lines } from './backup_import_validation';
import { write_backup_lines } from './backup_lines';
import type { backup_release_identity } from './backup_lines';
import type { backup_snapshot } from './backup_snapshot';
import { BACKUP_FORMAT_VERSION, BACKUP_RECORD_KINDS, PHONE_ONLY_BACKUP_RECORD_KINDS } from './backup_record_kinds';
import { describe, expect, it } from 'vitest';
import { UNRANGED_NUMBER_CONDITION } from './backup_condition_test_support';

const IMPORT_TEST_RELEASE_NUMBER = 202612191400;
const IMPORT_TEST_RELEASE_LABEL = '2026.12.19.14.00';

const IMPORT_TEST_IDENTITY: backup_release_identity = {
  release_label: valibot.parse(release_label_schema, IMPORT_TEST_RELEASE_LABEL),
  written_by_release_number: valibot.parse(release_number_schema, IMPORT_TEST_RELEASE_NUMBER),
};

const SHELF_IDS = ['shelf_first', 'shelf_second', 'shelf_third'];
const VALID_CATEGORIES = SHELF_IDS.map((shelf_id, shelf_position) => ({ category_id: shelf_id, name: shelf_id, position: shelf_position, hidden_media_ids: [], hidden_media_mode: DEFAULT_HIDDEN_MEDIA_MODE }));
const VALID_CUSTOM_DISLIKES: backup_snapshot['custom_dislikes'] = [
  // jscpd:ignore-start - different meaning: each row is its own validation fixture record
  { field_name: CUSTOM_DISLIKE_FIELDS.episodes, strength: CUSTOM_DISLIKE_STRENGTH.strong, condition: { include_missing: false, condition_kind: CONDITION_KIND_NUMBER, range: null } },
  { field_name: CUSTOM_DISLIKE_FIELDS.weighted_score, strength: CUSTOM_DISLIKE_STRENGTH.strong, condition: { include_missing: true, condition_kind: CONDITION_KIND_NUMBER, range: null } },
  // jscpd:ignore-end
];
const VALID_FEATURE_SELECTIONS = [filter_record_of(ALGORITHM_FEATURES.weighted_score, true)];
const VALID_SETTINGS = [{ value: COLOR_SCHEME_VALUES.dark, entry_name: COLOR_SCHEME_ENTRY.entry_name }];

const VALID_SNAPSHOT: backup_snapshot = {
  categories: VALID_CATEGORIES,
  custom_dislikes: VALID_CUSTOM_DISLIKES,
  feature_selections: VALID_FEATURE_SELECTIONS,
  settings: VALID_SETTINGS,
};

const VALID_SECTIONS: Record<string, readonly unknown[]> = {
  [BACKUP_RECORD_KINDS.category]: VALID_CATEGORIES,
  [BACKUP_RECORD_KINDS.custom_dislike]: VALID_CUSTOM_DISLIKES,
  [BACKUP_RECORD_KINDS.feature_selection]: VALID_FEATURE_SELECTIONS,
  [BACKUP_RECORD_KINDS.setting]: VALID_SETTINGS,
};

const PHONE_ONLY_RECORDS = [{ shape: 'nobody on the web reads this' }, 'not even an object'];

/** The valid file with some sections replaced or added, written through the kernel writer so the manifest counts always match. */
function build_import_lines(section_overrides: Record<string, readonly unknown[]>, container_kind: container_manifest_line['kind'] = CONTAINER_KIND_BACKUP): string[] {
  const import_sections = Object.entries({ ...VALID_SECTIONS, ...section_overrides });
  const import_manifest: container_manifest_line = {
    kind: container_kind,
    format_version: BACKUP_FORMAT_VERSION,
    release_label: IMPORT_TEST_IDENTITY.release_label,
    written_by_release_number: IMPORT_TEST_IDENTITY.written_by_release_number,
    record_counts: Object.fromEntries(import_sections.map(([counted_kind, counted_records]) => [counted_kind, counted_records.length])),
  };
  const import_records = import_sections.flatMap(([line_kind, line_records]) =>
    line_records.map((line_record) => ({ record_kind: line_kind, record: line_record })),
  );
  return [...write_container_lines(import_manifest, import_records)];
}

function as_text_lines(import_lines: readonly string[]): AsyncIterable<string> {
  const encoded_import = new TextEncoder().encode(import_lines.join('\n'));
  return split_utf8_lines([encoded_import]);
}

async function read_refusal_reason(import_lines: readonly string[]): Promise<unknown> {
  try {
    await validate_backup_lines(as_text_lines(import_lines));
  } catch (refusal) {
    if (refusal instanceof backup_import_error) {
      return refusal.failure.reason;
    }
    return refusal instanceof container_format_error ? refusal.reason : refusal;
  }
  return undefined;
}

interface refused_import {
  readonly label: string;
  readonly lines: readonly string[];
  readonly reason: string;
}

interface refused_section {
  readonly label: string;
  readonly section_kind: string;
  readonly records: readonly unknown[];
}

const INVALID_SECTIONS: readonly refused_section[] = [
  { label: 'a category without a name', section_kind: BACKUP_RECORD_KINDS.category, records: [{ category_id: 'nameless', name: '', position: 0, hidden_media_ids: [], hidden_media_mode: DEFAULT_HIDDEN_MEDIA_MODE }] },
  {
    label: 'a custom dislike for a field that does not exist',
    section_kind: BACKUP_RECORD_KINDS.custom_dislike,
    records: [{ field_name: 'no_such_field', strength: CUSTOM_DISLIKE_STRENGTH.strong, condition: UNRANGED_NUMBER_CONDITION }],
  },
  { label: 'a feature selection for a feature that does not exist', section_kind: BACKUP_RECORD_KINDS.feature_selection, records: [{ feature_name: 'no_such_feature' }] },
  { label: 'a setting the app does not own', section_kind: BACKUP_RECORD_KINDS.setting, records: [{ entry_name: 'no_such_entry', value: 'anything' }] },
];

const REPEATED_KEY_SECTIONS: readonly refused_section[] = [
  { label: 'a repeated category id', section_kind: BACKUP_RECORD_KINDS.category, records: [...VALID_CATEGORIES, ...VALID_CATEGORIES] },
  { label: 'a repeated custom dislike field', section_kind: BACKUP_RECORD_KINDS.custom_dislike, records: [...VALID_CUSTOM_DISLIKES, ...VALID_CUSTOM_DISLIKES] },
  { label: 'a repeated feature selection', section_kind: BACKUP_RECORD_KINDS.feature_selection, records: [...VALID_FEATURE_SELECTIONS, ...VALID_FEATURE_SELECTIONS] },
  { label: 'a repeated setting name', section_kind: BACKUP_RECORD_KINDS.setting, records: [...VALID_SETTINGS, ...VALID_SETTINGS] },
];

const NO_CATEGORY_SECTIONS: readonly refused_section[] = [{ label: 'no category at all', section_kind: BACKUP_RECORD_KINDS.category, records: [] }];

function refuse_sections(sections_to_refuse: readonly refused_section[], refusal_reason: string): refused_import[] {
  return sections_to_refuse.map((section_to_refuse) => ({
    label: section_to_refuse.label,
    lines: build_import_lines({ [section_to_refuse.section_kind]: section_to_refuse.records }),
    reason: refusal_reason,
  }));
}

const WHOLE_VALID_LINES = build_import_lines({});

const REFUSED_IMPORTS: readonly refused_import[] = [
  ...refuse_sections(INVALID_SECTIONS, BACKUP_IMPORT_FAILURE_REASONS.invalid_records),
  ...refuse_sections(REPEATED_KEY_SECTIONS, BACKUP_IMPORT_FAILURE_REASONS.repeated_key),
  ...refuse_sections(NO_CATEGORY_SECTIONS, BACKUP_IMPORT_FAILURE_REASONS.too_few_categories),
  { label: 'a container that is not a backup', lines: build_import_lines({}, CONTAINER_KIND_INITIAL_DATA), reason: BACKUP_IMPORT_FAILURE_REASONS.wrong_container_kind },
  { label: 'a record kind nobody owns', lines: build_import_lines({ mystery_kind: [{ anything: true }] }), reason: BACKUP_IMPORT_FAILURE_REASONS.unknown_record_kind },
  { label: 'a record count that does not match the manifest', lines: WHOLE_VALID_LINES.slice(0, WHOLE_VALID_LINES.length - 1), reason: CONTAINER_FAILURE_REASONS.count_mismatch },
];

describe('backup import validation (pass 1)', () => {
  it('returns the written snapshot unchanged when every set is valid', async () => {
    const written_lines = [...write_backup_lines(VALID_SNAPSHOT, IMPORT_TEST_IDENTITY)];
    const validated_import = await validate_backup_lines(as_text_lines(written_lines));
    expect(validated_import.backup_to_restore).toEqual(VALID_SNAPSHOT);
    expect(validated_import.skipped_phone_only_record_count).toBe(0);
  });

  it('counts phone-only records and never reads their shape', async () => {
    const phone_only_lines = build_import_lines({ [PHONE_ONLY_BACKUP_RECORD_KINDS.airing_user_state]: PHONE_ONLY_RECORDS });
    const validated_import = await validate_backup_lines(as_text_lines(phone_only_lines));
    expect(validated_import.skipped_phone_only_record_count).toBe(PHONE_ONLY_RECORDS.length);
    expect(validated_import.backup_to_restore).toEqual(VALID_SNAPSHOT);
  });

  it.each(REFUSED_IMPORTS)('refuses $label', async (refused_case) => {
    expect(await read_refusal_reason(refused_case.lines)).toBe(refused_case.reason);
  });
});
