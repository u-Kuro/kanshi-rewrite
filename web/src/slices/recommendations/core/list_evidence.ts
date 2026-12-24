import { LIKED_SCORE_SHARE } from './list_evidence_constants';
import type { pool_statistics } from './pool_statistics';
import { smoothed_picks, type smoothing_layout } from './smoothed_picks';
import { number_at } from './number_access';

/** What the list evidence needs of the pool: the row of each media id, and what the smoothing of the picks needs. */
export type list_evidence_layout = Pick<pool_statistics, 'row_of_media_id'> & smoothing_layout;

/** What the list says per pool row: one flag per row (1 or 0) for picked, fitted and liked, and the pick share the list leads to expect. */
export interface list_evidence {
  readonly picked: Uint8Array;
  readonly fitted: Uint8Array;
  readonly high: Uint8Array;
  readonly expected_pick_share: Float64Array;
}

/**
 * The evidence of a list per pool row (old listEvidence). The score of a listed title is NaN when the title is not fitted: it is still
 * picked, but neither fitted nor liked. A listed title that is not in the pool is skipped.
 */
export function collect_list_evidence(
  layout: list_evidence_layout,
  listed_media_ids: readonly number[],
  scores: Float64Array,
  score_maximum: number,
): list_evidence {
  const picked = new Uint8Array(layout.size);
  const fitted = new Uint8Array(layout.size);
  const high = new Uint8Array(layout.size);
  const liked_score_floor = LIKED_SCORE_SHARE * score_maximum;
  listed_media_ids.forEach((media_id, position) => {
    const row = layout.row_of_media_id.get(media_id);
    if (row === undefined) {
      return;
    }
    picked[row] = 1;
    const score = number_at(scores, position);
    if (Number.isNaN(score)) {
      return;
    }
    fitted[row] = 1;
    if (score >= liked_score_floor) {
      high[row] = 1;
    }
  });
  return { picked, fitted, high, expected_pick_share: smoothed_picks(layout, picked) };
}
