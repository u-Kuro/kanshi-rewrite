import { AFFINITY_KINDS } from './affinity_kind_constants';
import type { AFFINITY_KIND_VALUES } from './affinity_kind_constants';
import { CONTENT_DECIMAL_PLACES } from './encoder_contents_constants';
import { CONTENT_DISLIKED_SHARE, CONTENT_FAVORITE_SHARE, CONTENT_MIN_VALUE } from './feature_encoder_constants';
import { TASTE_SPAN_WIDTH } from './affinity_scale_constants';

export type affinity_kind = (typeof AFFINITY_KIND_VALUES)[number];

/** A low item value is disliked; a high one is a favourite only when you scored a title of the item high; every other one is an other. */
export function kind_of_taste(taste: number, has_liked_title: boolean): affinity_kind {
  if (taste <= CONTENT_DISLIKED_SHARE) {
    return AFFINITY_KINDS.disliked;
  }
  return taste >= CONTENT_FAVORITE_SHARE && has_liked_title ? AFFINITY_KINDS.favorite : AFFINITY_KINDS.other;
}

/** An item value on the score scale of the user (0 is neutral, below 0 is disliked) and the kind it falls in. */
export interface measured_taste {
  readonly affinity_value: number;
  readonly kind: affinity_kind;
}

/**
 * An item value (0.5 neutral) scaled to the top score of the user and rounded as the old contents did, with its kind; null when the scaled
 * value is under CONTENT_MIN_VALUE.
 */
export function measure_taste(taste: number, has_liked_title: boolean, max_score: number): measured_taste | null {
  const scaled_value = (TASTE_SPAN_WIDTH * taste - 1) * max_score;
  if (Math.abs(scaled_value) >= CONTENT_MIN_VALUE) {
    return { affinity_value: Number(scaled_value.toFixed(CONTENT_DECIMAL_PLACES)), kind: kind_of_taste(taste, has_liked_title) };
  }
  return null;
}
