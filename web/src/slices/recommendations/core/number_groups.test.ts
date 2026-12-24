import { describe, expect, it } from 'vitest';
import { MEDIA_FIELD_NAMES } from '../../../kernel';
import { cluster_name, cut_is_at_or_below, cut_is_below } from './cluster_keys';
import type { number_cluster } from './cluster_keys';
import { CLUSTER_DEGREE_METHOD, CLUSTER_DENSITY_METHOD } from './cluster_keys_constants';
import type { feature_media } from './feature_media';
import { items_by_position, media_with } from './feature_row_test_support';
import { rank_number_group_affinities, ranked_cluster_of_column } from './number_groups';
import { affinity_values_by_key, fit_two_sided_encoder, is_liked_position, TWO_SIDED_SCORE_MAXIMUM } from './two_sided_encoder_test_support';

const COLUMN = MEDIA_FIELD_NAMES.episodes;
const UNUSED_COLUMN = MEDIA_FIELD_NAMES.duration;
const POOL_SIZE = 40;
const FIRST_NUMBER_MEDIA_ID = 6000;
const SHORT_EPISODES = 12;
const LONG_EPISODES = 100;
const EPISODE_JITTER_STEPS = 3;
const BIN_COUNT = 2;
const FIRST_CUT = 50;
const MISSING_EPISODES_MESSAGE = 'The encoder has no number group for the episodes.';

interface choice_case {
  readonly density_cuts: readonly number[];
  readonly degree_cuts: readonly number[];
  readonly chosen_method: string | undefined;
}

const CHOICE_CASES: readonly choice_case[] = [
  { density_cuts: [FIRST_CUT], degree_cuts: [FIRST_CUT], chosen_method: CLUSTER_DENSITY_METHOD },
  { density_cuts: [], degree_cuts: [FIRST_CUT], chosen_method: CLUSTER_DEGREE_METHOD },
  { density_cuts: [], degree_cuts: [], chosen_method: undefined },
];

function cluster_with(method_name: string, cuts: readonly number[]): number_cluster {
  return {
    name: cluster_name(COLUMN, method_name),
    column_index: 0,
    cuts: Float64Array.from(cuts),
    cut_comparison: method_name === CLUSTER_DENSITY_METHOD ? cut_is_at_or_below : cut_is_below,
  };
}

function episode_media_at(position: number): feature_media {
  const base_episodes = is_liked_position(position) ? SHORT_EPISODES : LONG_EPISODES;
  return media_with({ media_id: FIRST_NUMBER_MEDIA_ID + position, episodes: base_episodes + (position % EPISODE_JITTER_STEPS) });
}

const ENCODER = fit_two_sided_encoder(items_by_position(POOL_SIZE, episode_media_at));

describe('ranked_cluster_of_column', () => {
  it.each(CHOICE_CASES)('with density cuts $density_cuts and degree cuts $degree_cuts it takes $chosen_method', ({ density_cuts, degree_cuts, chosen_method }) => {
    const clusters = [cluster_with(CLUSTER_DENSITY_METHOD, density_cuts), cluster_with(CLUSTER_DEGREE_METHOD, degree_cuts)];
    const expected_name = chosen_method === undefined ? undefined : cluster_name(COLUMN, chosen_method);
    expect(ranked_cluster_of_column(COLUMN, clusters)?.name).toBe(expected_name);
  });
});

describe('the number groups of the encoder', () => {
  it('rank the episode bins by range label, the liked short bin above zero and the disliked long bin below', () => {
    const episodes_group = ENCODER.number_groups.find((candidate) => candidate.group_name === COLUMN);
    if (episodes_group === undefined) {
      throw new Error(MISSING_EPISODES_MESSAGE);
    }
    const [short_label, long_label] = episodes_group.range_labels;
    const affinity_of_label = affinity_values_by_key(rank_number_group_affinities(episodes_group, TWO_SIDED_SCORE_MAXIMUM));
    expect(episodes_group.range_labels).toHaveLength(BIN_COUNT);
    expect(affinity_of_label.get(short_label ?? '')).toBeGreaterThan(0);
    expect(affinity_of_label.get(long_label ?? '')).toBeLessThan(0);
  });

  it('leave out a column whose values have no cut', () => {
    expect(ENCODER.number_groups.some((candidate) => candidate.group_name === UNUSED_COLUMN)).toBe(false);
  });
});
