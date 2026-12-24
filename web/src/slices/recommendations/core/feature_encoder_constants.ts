import * as valibot from 'valibot';
import { MEDIA_FIELD_NAMES } from '../../../kernel';
import { ALGORITHM_FEATURE_GROUPS, ALGORITHM_FEATURES } from '../../algorithm_filter';
import { cluster_pair_names } from './cluster_keys';
import { CLUSTER_NAME_SEPARATOR } from './cluster_keys_constants';
import { LIKED_SCORE_SHARE } from './list_evidence_constants';

/** One formula of an affinity group: a string is an affinity base, a list combines its members by mean, min and max (old GROUPS). */
export type affinity_formula = string | readonly affinity_formula[];

/** A leaf is one affinity base, not a list of members. */
export function is_leaf_formula(formula: affinity_formula): formula is string {
  return valibot.is(valibot.string(), formula);
}

/**
 * The combined affinity groups, in feature order (old GROUPS). The first four are the groups of the algorithm filter (plain bases in both).
 * D89: the origin group is the one origin column, and the relations breadth
 * group has only the relations_count pair, because media.source replaces the four relation-derived origin columns.
 */
export const AFFINITY_GROUPS = {
  identity: ALGORITHM_FEATURE_GROUPS.identity,
  origin: ALGORITHM_FEATURE_GROUPS.origin,
  content: ALGORITHM_FEATURE_GROUPS.content,
  production: ALGORITHM_FEATURE_GROUPS.production,
  production_breadth: [
    cluster_pair_names(ALGORITHM_FEATURES.studios_main_count),
    cluster_pair_names(ALGORITHM_FEATURES.studios_credited_count),
  ],
  relations_breadth: [cluster_pair_names(ALGORITHM_FEATURES.relations_count)],
  length: [
    cluster_pair_names(ALGORITHM_FEATURES.episodes),
    [cluster_pair_names(ALGORITHM_FEATURES.chapters), cluster_pair_names(ALGORITHM_FEATURES.volumes)],
  ],
  content_breadth: [cluster_pair_names(ALGORITHM_FEATURES.genres_count), cluster_pair_names(ALGORITHM_FEATURES.tags_count)],
} satisfies Record<string, readonly affinity_formula[]>;

/**
 * The bases with no group of their own: each goes straight into the overall affinity (a multi value base gives its mean, min and max to the
 * overall mean, min and max; the two clusterings of a number are two leaves, not combined first).
 */
export const OVERALL_LEAVES: readonly string[] = [
  ALGORITHM_FEATURES.release_status,
  ALGORITHM_FEATURES.season,
  ALGORITHM_FEATURES.country,
  ALGORITHM_FEATURES.relations,
  ...cluster_pair_names(ALGORITHM_FEATURES.duration),
  ...cluster_pair_names(ALGORITHM_FEATURES.popularity),
  ...cluster_pair_names(ALGORITHM_FEATURES.weighted_score),
  ...cluster_pair_names(ALGORITHM_FEATURES.favourites_rate),
  ...cluster_pair_names(ALGORITHM_FEATURES.season_year),
];

export const OVERALL_GROUP_NAME = 'overall';

/** The names of the groups that have affinity features, in feature order: the groups, then the overall one. */
export const AFFINITY_GROUP_NAMES: readonly string[] = [...Object.keys(AFFINITY_GROUPS), OVERALL_GROUP_NAME];

/** The groups of a record that list item values, and the affinity base of each (studios: the main ones only). */
export const CONTENT_BASES = {
  genres: ALGORITHM_FEATURES.genres,
  tags: ALGORITHM_FEATURES.tags,
  studios: ALGORITHM_FEATURES.studios_main,
  media_types: ALGORITHM_FEATURES.media_type,
  formats: MEDIA_FIELD_NAMES.format,
  seasons: MEDIA_FIELD_NAMES.season,
  countries: ALGORITHM_FEATURES.country,
  release_statuses: MEDIA_FIELD_NAMES.release_status,
  sources: ALGORITHM_FEATURES.origin,
} as const;

/**
 * An item whose value (0 to 1, 0.5 is neutral) reaches this, and which has a title you scored high, is a favourite. D95: the old worker wrote
 * 0.7 twice (this and LIKED_SCORE_SHARE) and the source rules allow a number once, so the share is derived from the liked share; the value is the same.
 */
export const CONTENT_FAVORITE_SHARE = LIKED_SCORE_SHARE;

/** An item whose value (before scaling by the top score) is at most this is disliked. */
export const CONTENT_DISLIKED_SHARE = 1 - CONTENT_FAVORITE_SHARE;

/** A listed value is at least this on the score scale of the user; an item under it is left out. */
export const CONTENT_MIN_VALUE = 0.01;

/** The parts of a feature name are joined by the separator of the cluster names; a character XGBoost rejects is replaced by it. */
export const FEATURE_NAME_SEPARATOR = CLUSTER_NAME_SEPARATOR;

/** A value column is named base, this separator and the value (old base__value). */
export const VALUE_NAME_SEPARATOR = FEATURE_NAME_SEPARATOR + FEATURE_NAME_SEPARATOR;

export const AFFINITY_NAME_SUFFIX = 'affinity';

/** XGBoost rejects these characters in feature names. */
export const UNSAFE_NAME_CHARACTERS = /[[\]<]/gu;
