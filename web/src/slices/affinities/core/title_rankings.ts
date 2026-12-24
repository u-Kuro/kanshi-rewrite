import type { affinity_ranking_record } from '../../recommendations';

/** The items one title has, per ranked group. A number group names the range the title's number falls in. */
export type title_item_names = ReadonlyMap<string, readonly string[]>;

/** What one title has of the whole ranking: the same entries with the same values and order. A group with none of them is left out. */
export function rankings_of_title(rankings: Readonly<affinity_ranking_record>, item_names: title_item_names): affinity_ranking_record {
  return rankings.flatMap((ranking) => {
    const owned_names = new Set(item_names.get(ranking.group_name));
    const entries = ranking.entries.filter((entry) => owned_names.has(String(entry.item_key)));
    return entries.length === 0 ? [] : [{ group_name: ranking.group_name, entries }];
  });
}
