import * as valibot from 'valibot';
import { CONTAINER_KIND_BACKUP, open_container } from '../../../kernel';
import type { opened_container } from '../../../kernel';
import { algorithm_filter_record_schema } from '../../algorithm_filter';
import { category_record_schema, MINIMUM_CATEGORY_COUNT } from '../../categories';
import { custom_dislike_record_schema } from '../../custom_dislikes';
import { settings_stored_entry_schema } from '../../settings';
import { BACKUP_IMPORT_FAILURE_REASONS, backup_import_error } from './backup_import_error';
import { BACKUP_RECORD_KINDS, PHONE_ONLY_BACKUP_RECORD_KINDS } from './backup_record_kinds';
import type { backup_snapshot } from './backup_snapshot';
import type { backup_record_kind } from './backup_record_kinds';

/** What pass 1 of an import returns: the checked snapshot to restore, and how many phone-only records were left unread. */
export interface validated_backup {
  readonly backup_to_restore: backup_snapshot;
  readonly skipped_phone_only_record_count: number;
}

type records_by_kind = ReadonlyMap<string, unknown[]>;

interface grouped_backup_records {
  readonly grouped_records: records_by_kind;
  readonly skipped_phone_only_record_count: number;
}

const WEB_RECORD_KINDS: readonly string[] = Object.values(BACKUP_RECORD_KINDS);
const PHONE_ONLY_RECORD_KINDS: readonly string[] = Object.values(PHONE_ONLY_BACKUP_RECORD_KINDS);

async function group_records_by_kind(opened_backup: opened_container): Promise<grouped_backup_records> {
  const grouped_records = new Map<string, unknown[]>(WEB_RECORD_KINDS.map((web_kind): [string, unknown[]] => [web_kind, []]));
  let skipped_phone_only_record_count = 0;
  for await (const backup_record_line of opened_backup.records) {
    const web_records = grouped_records.get(backup_record_line.record_kind);
    if (web_records !== undefined) {
      web_records.push(backup_record_line.record);
    } else if (PHONE_ONLY_RECORD_KINDS.includes(backup_record_line.record_kind)) {
      skipped_phone_only_record_count += 1;
    } else {
      throw new backup_import_error({
        reason: BACKUP_IMPORT_FAILURE_REASONS.unknown_record_kind,
        detail: 'The file holds a record of a kind this app does not know',
        record_kind: backup_record_line.record_kind,
      });
    }
  }
  return { grouped_records, skipped_phone_only_record_count };
}

/** Checks every record of one kind against its schema, then refuses a repeated key, because a key outside the values would let the later record silently replace the earlier one. */
function check_record_set<record_schema extends valibot.GenericSchema>(
  set_kind: backup_record_kind,
  record_schema: record_schema,
  grouped_records: records_by_kind,
  read_record_key: (checked_record: valibot.InferOutput<record_schema>) => string,
): valibot.InferOutput<record_schema>[] {
  const set_result = valibot.safeParse(valibot.array(record_schema), grouped_records.get(set_kind) ?? []);
  if (!set_result.success) {
    throw new backup_import_error({
      reason: BACKUP_IMPORT_FAILURE_REASONS.invalid_records,
      detail: 'A record does not pass the schema of its kind',
      record_kind: set_kind,
    });
  }
  const record_keys = set_result.output.map(read_record_key);
  if (new Set(record_keys).size !== record_keys.length) {
    throw new backup_import_error({
      reason: BACKUP_IMPORT_FAILURE_REASONS.repeated_key,
      detail: 'Two records of one kind share a key',
      record_kind: set_kind,
    });
  }
  return set_result.output;
}

/** Pass 1 of a backup import: reads the whole file, checks it, and touches no store. Failures throw backup_import_error, or the container reader's own error when the container itself is broken. */
export async function validate_backup_lines(backup_lines: AsyncIterable<string>): Promise<validated_backup> {
  const opened_backup = await open_container(backup_lines);
  if (opened_backup.manifest.kind !== CONTAINER_KIND_BACKUP) {
    throw new backup_import_error({ reason: BACKUP_IMPORT_FAILURE_REASONS.wrong_container_kind, detail: 'The file is a container, but not a backup' });
  }
  const { grouped_records, skipped_phone_only_record_count } = await group_records_by_kind(opened_backup);
  const categories = check_record_set(BACKUP_RECORD_KINDS.category, category_record_schema, grouped_records, (checked_category) => checked_category.category_id);
  if (categories.length < MINIMUM_CATEGORY_COUNT) {
    throw new backup_import_error({
      reason: BACKUP_IMPORT_FAILURE_REASONS.too_few_categories,
      detail: 'A backup must hold at least one category',
      record_kind: BACKUP_RECORD_KINDS.category,
    });
  }
  const backup_to_restore: backup_snapshot = {
    categories,
    custom_dislikes: check_record_set(BACKUP_RECORD_KINDS.custom_dislike, custom_dislike_record_schema, grouped_records, (checked_dislike) => checked_dislike.field_name),
    feature_selections: check_record_set(BACKUP_RECORD_KINDS.feature_selection, algorithm_filter_record_schema, grouped_records, (checked_selection) => checked_selection.feature_name),
    settings: check_record_set(BACKUP_RECORD_KINDS.setting, settings_stored_entry_schema, grouped_records, (checked_setting) => checked_setting.entry_name),
  };
  return { backup_to_restore, skipped_phone_only_record_count };
}
