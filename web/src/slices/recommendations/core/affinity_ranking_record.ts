import * as valibot from 'valibot';
import { finite_number_schema, non_empty_string_schema } from '../../../kernel';
import { AFFINITY_KIND_VALUES } from './affinity_kind_constants';

const REPEATED_AFFINITY_ITEM_KEY_MESSAGE = 'The group holds one item key twice';
const REPEATED_AFFINITY_GROUP_NAME_MESSAGE = 'The affinity ranking holds one group name twice';

function has_repeated_value(values: readonly (string | number)[]): boolean {
  return new Set(values).size !== values.length;
}

/** One ranked item as stored: its key, its value on the score scale of the user (0 is neutral, below 0 is disliked) and the kind it falls in. */
export const affinity_entry_record_schema = valibot.strictObject({
  item_key: valibot.union([non_empty_string_schema, finite_number_schema]),
  affinity_value: finite_number_schema,
  kind: valibot.picklist(AFFINITY_KIND_VALUES),
  contributes: valibot.boolean(),
});
export type affinity_entry_record = valibot.InferOutput<typeof affinity_entry_record_schema>;

/** The ranked items of one group (genres, tags, studios), the strongest first, one entry per item key. */
export const group_affinity_ranking_record_schema = valibot.strictObject({
  group_name: non_empty_string_schema,
  entries: valibot.pipe(
    valibot.array(affinity_entry_record_schema),
    valibot.check((entry_records) => !has_repeated_value(entry_records.map((entry_record) => entry_record.item_key)), REPEATED_AFFINITY_ITEM_KEY_MESSAGE),
  ),
});
export type group_affinity_ranking_record = valibot.InferOutput<typeof group_affinity_ranking_record_schema>;

/** The whole stored ranking: one record per group, each group name once. */
export const affinity_ranking_record_schema = valibot.pipe(
  valibot.array(group_affinity_ranking_record_schema),
  valibot.check((group_records) => !has_repeated_value(group_records.map((group_record) => group_record.group_name)), REPEATED_AFFINITY_GROUP_NAME_MESSAGE),
);
export type affinity_ranking_record = valibot.InferOutput<typeof affinity_ranking_record_schema>;
