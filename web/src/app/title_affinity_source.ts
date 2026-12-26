import { read_media_entry } from '../slices/catalog';
import type { media_footer_facts } from '../slices/media_list';
import { read_title_items, type affinity_ranking_record } from '../slices/recommendations';

/** The affinities one title offers: none before a run has ranked any. */
export function create_title_affinity_source(
  database: IDBDatabase,
  rankings: Readonly<affinity_ranking_record>,
  media_id: number,
): media_footer_facts['affinities'] {
  if (rankings.length === 0) {
    return null;
  }
  return {
    rankings,
    load_title_facts: async () => {
      const [title_items, media_entry] = await Promise.all([read_title_items(database, media_id), read_media_entry(database, media_id)]);
      return {
        item_names: new Map(title_items?.groups.map((owned_group) => [owned_group.group_name, owned_group.item_names])),
        tag_ranks: new Map(media_entry?.tags.map((tag) => [tag.name, tag.rank])),
      };
    },
  };
}
