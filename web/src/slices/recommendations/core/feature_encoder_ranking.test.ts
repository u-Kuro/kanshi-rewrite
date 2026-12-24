import { describe, expect, it } from 'vitest';
import { rank_group_affinities } from './affinity_ranking';
import { CONTENT_BASES } from './feature_encoder_constants';
import type { feature_media } from './feature_media';
import { COUNTRY_JAPAN, items_by_position, media_with } from './feature_row_test_support';
import { affinity_values_by_key, fit_two_sided_encoder, is_liked_position, TWO_SIDED_SCORE_MAXIMUM } from './two_sided_encoder_test_support';
import { MEDIA_FORMAT, MEDIA_RELEASE_STATUS, MEDIA_SEASON, MEDIA_SOURCE, MEDIA_TYPE } from '../../../kernel';

const POOL_SIZE = 40;
const FIRST_RANKING_MEDIA_ID = 4000;
const SECOND_COUNTRY = 'KR';
const MISSING_VALUES_MESSAGE = 'The enum has fewer than two values.';
const MISSING_GROUP_MESSAGE = 'The encoder has no content group for this base.';

function two_values_of(values: Readonly<Record<string, string>>): readonly [string, string] {
  const [first_value, second_value] = Object.values(values);
  if (first_value === undefined || second_value === undefined) {
    throw new Error(MISSING_VALUES_MESSAGE);
  }
  return [first_value, second_value];
}

const TYPE_PAIR = [MEDIA_TYPE.anime, MEDIA_TYPE.manga] as const;
const FORMAT_PAIR = two_values_of(MEDIA_FORMAT);
const SEASON_PAIR = two_values_of(MEDIA_SEASON);
const COUNTRY_PAIR = [COUNTRY_JAPAN, SECOND_COUNTRY] as const;
const STATUS_PAIR = two_values_of(MEDIA_RELEASE_STATUS);
const SOURCE_PAIR = two_values_of(MEDIA_SOURCE);

// Every categorical column takes its first value on the liked side and its second value on the disliked side.
const LIKED_FIELDS = {
  media_type: TYPE_PAIR[0],
  format: FORMAT_PAIR[0],
  season: SEASON_PAIR[0],
  country: COUNTRY_PAIR[0],
  release_status: STATUS_PAIR[0],
  source: SOURCE_PAIR[0],
} satisfies Partial<feature_media>;
const DISLIKED_FIELDS = {
  media_type: TYPE_PAIR[1],
  format: FORMAT_PAIR[1],
  season: SEASON_PAIR[1],
  country: COUNTRY_PAIR[1],
  release_status: STATUS_PAIR[1],
  source: SOURCE_PAIR[1],
} satisfies Partial<feature_media>;
const VALUES_OF_BASE: Readonly<Record<string, readonly string[]>> = {
  [CONTENT_BASES.media_types]: TYPE_PAIR,
  [CONTENT_BASES.formats]: FORMAT_PAIR,
  [CONTENT_BASES.seasons]: SEASON_PAIR,
  [CONTENT_BASES.countries]: COUNTRY_PAIR,
  [CONTENT_BASES.release_statuses]: STATUS_PAIR,
  [CONTENT_BASES.sources]: SOURCE_PAIR,
};

function side_media_at(position: number): feature_media {
  return media_with({ ...(is_liked_position(position) ? LIKED_FIELDS : DISLIKED_FIELDS), media_id: FIRST_RANKING_MEDIA_ID + position });
}

const ENCODER = fit_two_sided_encoder(items_by_position(POOL_SIZE, side_media_at));

describe('the added content groups of the encoder', () => {
  it.each(Object.entries(VALUES_OF_BASE))('rank %s with one entry per value, the liked value above zero and the disliked value below', (base_name, values) => {
    const group = ENCODER.content_groups.find((candidate) => candidate.base_name === base_name);
    if (group === undefined) {
      throw new Error(MISSING_GROUP_MESSAGE);
    }
    const affinity_of_key = affinity_values_by_key(rank_group_affinities(group, TWO_SIDED_SCORE_MAXIMUM));
    expect([...affinity_of_key.keys()].sort()).toEqual([...values].sort());
    expect(affinity_of_key.get(values[0] ?? '')).toBeGreaterThan(0);
    expect(affinity_of_key.get(values[1] ?? '')).toBeLessThan(0);
  });
});
