import * as valibot from 'valibot';
import { integer_schema, non_empty_string_schema } from '../../../kernel';

const item_name_list_schema = valibot.array(valibot.string());

/** The items one title has in one ranked group, named as the ranking of that group names them. */
const title_group_items_schema = valibot.strictObject({
  group_name: non_empty_string_schema,
  item_names: item_name_list_schema,
});

/** What one title has of the ranked groups, kept under its media id; a group it has nothing in is left out. */
export const title_items_record_schema = valibot.strictObject({
  media_id: integer_schema,
  groups: valibot.array(title_group_items_schema),
});
export type title_items_record = valibot.InferOutput<typeof title_items_record_schema>;

export const title_items_records_schema = valibot.array(title_items_record_schema);
