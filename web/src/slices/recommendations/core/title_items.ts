import { row_keys } from './cluster_keys';
import type { affinity_key, number_cluster } from './cluster_keys';
import type { content_group } from './encoder_contents';
import type { feature_row } from './feature_row';
import { range_label_of_bin } from './number_groups';
import type { number_group } from './number_groups';
import type { title_items_record } from './title_items_record';

/** What names the items of a row: the affinity bases in the order of the row keys, the clusterings and the ranked groups. */
export interface title_items_source {
  readonly number_groups: readonly number_group[];
  readonly bases: readonly string[];
  readonly clusters: readonly number_cluster[];
  readonly content_groups: readonly content_group[];
}

/** The items a row has in every ranked group, a number as the range it falls in. */
export function list_row_items(source: title_items_source, row: feature_row): title_items_record {
  const keys_per_base = row_keys(row, source.clusters);
  const keys_of = (base_name: string) => keys_per_base[source.bases.indexOf(base_name)] ?? [];
  const items_of = (group_name: string, base_name: string, name_of: (item_key: affinity_key) => string) => ({ group_name, item_names: keys_of(base_name).map(name_of) });
  const content_items = source.content_groups.map((group) => items_of(group.group_name, group.base_name, String));
  const number_items = source.number_groups.map((number_group_of_row) =>
    items_of(number_group_of_row.group_name, number_group_of_row.cluster_base_name, (bin_position) => range_label_of_bin(number_group_of_row, bin_position)),
  );
  return { media_id: row.media_id, groups: [...content_items, ...number_items].filter((number_group_of_row) => number_group_of_row.item_names.length > 0) };
}
