import { COMBINATION_STATISTICS } from './stat_combination_constants';
import { filter_record_of } from '../../algorithm_filter';
import type { algorithm_feature_name, algorithm_filter_record } from '../../algorithm_filter';
import { build_training_input } from './training_matrix';
import { describe, expect, it } from 'vitest';
import { fit_feature_encoder } from './feature_encoder';
import type { feature_encoder } from './feature_encoder';
import type { value_block } from './encoder_layout';
import { AFFINITY_NAME_SUFFIX, CONTENT_BASES, FEATURE_NAME_SEPARATOR, VALUE_NAME_SEPARATOR } from './feature_encoder_constants';
import type { feature_row } from './feature_row';
import { DECIMAL_SEASON_YEAR, GENRE_ACTION, GENRE_DRAMA, STUDIO_FIRST_MAIN, TAG_MECHA_ENTRY, media_with, items_by_position, positions_below, leading_number_columns } from './feature_row_test_support';
import { build_feature_row } from './feature_row';
import { fit_pool_statistics } from './pool_statistics';
import type { feature_media } from './feature_media';
import { NUMBER_COLUMNS } from './feature_constants';

const POOL_SIZE = 50;
const LISTED_COUNT = 12;
const HELD_OUT_COUNT = 2;
const POOL_FIRST_MEDIA_ID = 2000;
const POPULARITY_BASE = 500;
const POPULARITY_STEP = 37;
const WEIGHTED_SCORE_BASE = 55;
const WEIGHTED_SCORE_SPREAD = 30;
const DRAMA_PERIOD = 2;
const TAG_PERIOD = 3;
const SCORE_MAXIMUM = 100;
const FIRST_SCORE = 40;
const SCORE_STEP = 5;
const LOW_HELD_OUT_SCORE = 10;
const HIGH_HELD_OUT_SCORE = 100;
const ACTION_ONLY_POSITION = 0;
const ACTION_AND_DRAMA_POSITION = 1;
const MISSING_BLOCK_MESSAGE = 'The layout has no value block for this base.';
const MISSING_ROW_MESSAGE = 'The fixture has no listed row at this position.';

function candidate_at(pool_position: number): feature_media {
  return media_with({
    studios: [STUDIO_FIRST_MAIN],
    tags: pool_position % TAG_PERIOD === 0 ? [TAG_MECHA_ENTRY] : [],
    genres: pool_position % DRAMA_PERIOD === 0 ? [GENRE_ACTION] : [GENRE_ACTION, GENRE_DRAMA],
    weighted_score: WEIGHTED_SCORE_BASE + (pool_position % WEIGHTED_SCORE_SPREAD),
    popularity: POPULARITY_BASE + pool_position * POPULARITY_STEP,
    media_id: POOL_FIRST_MEDIA_ID + pool_position,
  });
}

function feature_row_of(candidate: feature_media): feature_row {
  return build_feature_row(candidate, DECIMAL_SEASON_YEAR);
}

const CANDIDATE_POOL = items_by_position(POOL_SIZE, candidate_at);
const STATISTICS = fit_pool_statistics(CANDIDATE_POOL, feature_row_of);
const USER_ROWS = CANDIDATE_POOL.slice(0, LISTED_COUNT).map(feature_row_of);
const USER_SCORES = USER_ROWS.map((_unused, position) => FIRST_SCORE + position * SCORE_STEP);
const TRAIN_COUNT = LISTED_COUNT - HELD_OUT_COUNT;
const TRAIN_POSITIONS = positions_below(TRAIN_COUNT);
const GROUP_NAMES = Object.keys(CONTENT_BASES);

function fit_with_scores(user_scores: readonly number[], excluded_features: readonly algorithm_feature_name[] = [], value_choices: readonly algorithm_filter_record[] = []): feature_encoder {
  return fit_feature_encoder({
    statistics: STATISTICS,
    user_rows: USER_ROWS,
    user_scores,
    train_positions: TRAIN_POSITIONS,
    score_maximum: SCORE_MAXIMUM,
    excluded_features,
    value_choices,
  });
}

const ENCODER = fit_with_scores(USER_SCORES);

function listed_row_at(position: number): feature_row {
  const row = USER_ROWS[position];
  if (row === undefined) {
    throw new Error(MISSING_ROW_MESSAGE);
  }
  return row;
}

function block_of(base_name: string): value_block {
  const block = ENCODER.layout.blocks[ENCODER.layout.bases.indexOf(base_name)];
  if (block === null || block === undefined) {
    throw new Error(MISSING_BLOCK_MESSAGE);
  }
  return block;
}

function value_column_name(base_name: string, value: string): string {
  return `${base_name}${VALUE_NAME_SEPARATOR}${value}`;
}

function column_of_value(base_name: string, value: string): number {
  const block = block_of(base_name);
  return block.offset + (block.positions.get(value) ?? Number.NaN);
}

function encoded_values_of(encoder: feature_encoder, row: feature_row): readonly number[] {
  const target = new Float64Array(encoder.feature_count).fill(Number.NaN);
  encoder.encode_row_into(row, target);
  return [...target];
}

describe('fit_feature_encoder', () => {
  it('names the number columns first and then one column per listed value, sorted, of each value base', () => {
    const genres_block = block_of(CONTENT_BASES.genres);
    expect(leading_number_columns(ENCODER.layout.feature_names)).toEqual([...NUMBER_COLUMNS]);
    expect(ENCODER.layout.feature_names.slice(genres_block.offset, genres_block.offset + genres_block.positions.size)).toEqual([
      value_column_name(CONTENT_BASES.genres, GENRE_ACTION),
      value_column_name(CONTENT_BASES.genres, GENRE_DRAMA),
    ]);
  });

  it('gives the studios base no value block and puts the affinity columns after every value block', () => {
    const value_column_total = ENCODER.layout.blocks.reduce((total, block) => total + (block?.positions.size ?? 0), 0);
    const affinity_names = ENCODER.layout.feature_names.slice(ENCODER.layout.affinity_offset);
    expect(ENCODER.layout.blocks[ENCODER.layout.bases.indexOf(CONTENT_BASES.studios)]).toBeNull();
    expect(ENCODER.layout.affinity_offset).toBe(NUMBER_COLUMNS.length + value_column_total);
    expect(affinity_names.every((name) => name.endsWith(`${FEATURE_NAME_SEPARATOR}${AFFINITY_NAME_SUFFIX}`))).toBe(true);
    expect(ENCODER.feature_count).toBe(ENCODER.layout.feature_names.length);
  });

  it('writes the row numbers first and marks the listed genres of the row in their value block', () => {
    const action_column = column_of_value(CONTENT_BASES.genres, GENRE_ACTION);
    const drama_column = column_of_value(CONTENT_BASES.genres, GENRE_DRAMA);
    const action_only_values = encoded_values_of(ENCODER, listed_row_at(ACTION_ONLY_POSITION));
    const both_genres_values = encoded_values_of(ENCODER, listed_row_at(ACTION_AND_DRAMA_POSITION));
    expect(leading_number_columns(action_only_values)).toEqual([...listed_row_at(ACTION_ONLY_POSITION).numbers]);
    expect([action_only_values[action_column], both_genres_values[action_column], both_genres_values[drama_column]]).toEqual([1, 1, 1]);
  });

  it('keeps the score of a held out row out of every encoded column', () => {
    const row = listed_row_at(ACTION_AND_DRAMA_POSITION);
    const with_scores = (held_out_score: number): readonly number[] =>
      encoded_values_of(fit_with_scores(USER_SCORES.map((score, position) => (position < TRAIN_COUNT ? score : held_out_score))), row);
    expect(with_scores(LOW_HELD_OUT_SCORE)).toEqual(with_scores(HIGH_HELD_OUT_SCORE));
  });

  it('shows only the content groups of the encoder for a row', () => {
    const contents = ENCODER.contents_of_row(listed_row_at(ACTION_AND_DRAMA_POSITION), SCORE_MAXIMUM);
    const shown_group_names = [contents.favorite_contents, contents.other_contents, contents.disliked_contents].flatMap((groups) => Object.keys(groups));
    expect(GROUP_NAMES).toEqual(expect.arrayContaining(shown_group_names));
  });
});

function encoded_by_name(encoder: feature_encoder): ReadonlyMap<string, number> {
  const values = new Float64Array(encoder.feature_count);
  encoder.encode_row_into(listed_row_at(0), values);
  return new Map(encoder.layout.feature_names.map((name, position): [string, number] => [name, values[position] ?? Number.NaN]));
}

function names_matching(encoder: feature_encoder, pattern: RegExp): readonly string[] {
  return encoder.layout.feature_names.filter((name) => pattern.test(name));
}

// jscpd:ignore-start - different meaning: each case checks its own exclusion
describe('excluded features', () => {
  it('leave no column in the training matrix and every other column keeps its value', () => {
    const reduced = fit_with_scores(USER_SCORES, ['genres', 'popularity']);
    const matrix = build_training_input(reduced, USER_ROWS, USER_SCORES, TRAIN_POSITIONS);
    expect(names_matching(reduced, /^(genres(?!_count)|popularity)/)).toEqual([]);
    expect(names_matching(reduced, /^content_/)).not.toEqual([]);
    expect(matrix.column_count).toBe(reduced.layout.feature_names.length);
    expect(matrix.column_count).toBeLessThan(ENCODER.feature_count);
    const full_values = encoded_by_name(ENCODER);
    const recombined = /^(identity|origin|content|production|length|overall)_|_breadth_/;
    for (const [name, value] of encoded_by_name(reduced)) {
      if (!recombined.test(name)) {
        expect([name, value]).toEqual([name, full_values.get(name)]);
      }
    }
  });

  it('drop a group only when all of its members are left out', () => {
    const reduced = fit_with_scores(USER_SCORES, ['genres', 'tags']);
    expect(names_matching(reduced, /^content_(mean|min|max)/)).toEqual([]);
    expect(names_matching(reduced, /^overall_/)).toHaveLength(COMBINATION_STATISTICS.length);
  });
});
// jscpd:ignore-end

describe('the items of a row per ranked group', () => {
  const described_row = listed_row_at(ACTION_AND_DRAMA_POSITION);
  const names_by_group = new Map(ENCODER.items_of_row(described_row).groups.map((group) => [group.group_name, group.item_names]));

  it('holds every item the shown contents of the row name', () => {
    const shown = ENCODER.contents_of_row(described_row, SCORE_MAXIMUM);
    const shown_groups = [shown.favorite_contents, shown.other_contents, shown.disliked_contents].flatMap((records) => Object.entries(records));
    for (const [group_name, values] of shown_groups) {
      expect(names_by_group.get(group_name) ?? []).toEqual(expect.arrayContaining(Object.keys(values)));
    }
  });

  it('names a number by a range of its group', () => {
    const owned_number_groups = ENCODER.number_groups.filter((group) => names_by_group.has(group.group_name));
    expect(owned_number_groups).not.toHaveLength(0);
    for (const group of owned_number_groups) {
      expect(group.range_labels).toEqual(expect.arrayContaining([...(names_by_group.get(group.group_name) ?? [])]));
    }
  });
});

describe('values filtered one by one', () => {
  const genres_choice = filter_record_of('genres', false);
  const statistic_names = COMBINATION_STATISTICS.map((statistic) => [CONTENT_BASES.genres, statistic, AFFINITY_NAME_SUFFIX].join(FEATURE_NAME_SEPARATOR));

  function values_by_name(encoder: feature_encoder, row_position: number, names: readonly string[]) {
    const values = encoded_values_of(encoder, listed_row_at(row_position));
    return names.map((name) => values[encoder.layout.feature_names.indexOf(name)]);
  }

  it.each([
    { label: 'an excluded value', choice: { ...genres_choice, excluded_values: [GENRE_DRAMA] } },
    { label: 'a value outside the included ones', choice: { ...genres_choice, included_values: [GENRE_ACTION] } },
  ])('leaves out $label, while the genre count still counts it', ({ choice }) => {
    const narrowed = fit_with_scores(USER_SCORES, [], [choice]);
    expect(narrowed.layout.feature_names).not.toContain(value_column_name(CONTENT_BASES.genres, GENRE_DRAMA));
    expect(narrowed.layout.feature_names).toContain(value_column_name(CONTENT_BASES.genres, GENRE_ACTION));
    expect(values_by_name(narrowed, ACTION_AND_DRAMA_POSITION, ['genres_count'])).toEqual([[GENRE_ACTION, GENRE_DRAMA].length]);
    // Both genres with one left out reads as the one-genre title, on the same scale as with every value.
    expect(values_by_name(narrowed, ACTION_AND_DRAMA_POSITION, statistic_names)).toEqual(values_by_name(ENCODER, ACTION_ONLY_POSITION, statistic_names));
    expect([narrowed.does_contribute('genres', GENRE_ACTION), narrowed.does_contribute('genres', GENRE_DRAMA)]).toEqual([true, false]);
  });
});
