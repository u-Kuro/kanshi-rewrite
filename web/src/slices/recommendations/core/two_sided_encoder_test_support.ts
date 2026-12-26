import type { group_affinity_ranking } from './affinity_ranking';
import type { affinity_key } from './cluster_keys';
import { fit_feature_encoder } from './feature_encoder';
import type { feature_encoder } from './feature_encoder';
import type { feature_media } from './feature_media';
import { build_feature_row } from './feature_row';
import type { feature_row } from './feature_row';
import { DECIMAL_SEASON_YEAR, positions_below, NOTHING_FILTERED } from './feature_row_test_support';
import { fit_pool_statistics } from './pool_statistics';

const SIDE_COUNT = 2;
const LISTED_COUNT = 12;
const HELD_OUT_COUNT = 2;
const LIKED_SCORE = 90;
const DISLIKED_SCORE = 20;
export const TWO_SIDED_SCORE_MAXIMUM = 100;

/** Even positions of the pool are the liked side, odd ones the disliked side. */
export function is_liked_position(position: number): boolean {
  return position % SIDE_COUNT === 0;
}

function row_of_pool_media(media: feature_media): feature_row {
  return build_feature_row(media, DECIMAL_SEASON_YEAR);
}

/** An encoder fitted on a pool whose first titles are listed: the liked side scored high, the disliked side low, the last titles held out. */
export function fit_two_sided_encoder(pool_media: readonly feature_media[]): feature_encoder {
  const listed_rows = pool_media.slice(0, LISTED_COUNT).map(row_of_pool_media);
  return fit_feature_encoder({
    statistics: fit_pool_statistics(pool_media, row_of_pool_media),
    user_rows: listed_rows,
    user_scores: listed_rows.map((_unused, position) => (is_liked_position(position) ? LIKED_SCORE : DISLIKED_SCORE)),
    train_positions: positions_below(LISTED_COUNT - HELD_OUT_COUNT),
    score_maximum: TWO_SIDED_SCORE_MAXIMUM,
    ...NOTHING_FILTERED,
  });
}

/** The affinity value of every ranked item key. */
export function affinity_values_by_key(ranking: group_affinity_ranking): ReadonlyMap<affinity_key, number> {
  return new Map(ranking.entries.map((entry): [affinity_key, number] => [entry.item_key, entry.affinity_value]));
}
