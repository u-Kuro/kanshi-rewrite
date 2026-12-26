import type { affinity_key } from './cluster_keys';
import type { algorithm_filter_record } from '../../algorithm_filter';
import type { algorithm_feature_name } from '../../algorithm_filter';
import { list_row_contents } from './encoder_contents';
import { excluded_base_names } from './feature_exclusions';
import { collect_list_evidence } from './list_evidence';
import type { content_base_column, content_group, row_contents } from './encoder_contents';
import { build_encoder_row_context, encode_row } from './encoder_row';
import type { encoder_row_context } from './encoder_row';
import { build_layout, collect_vocabularies } from './encoder_layout';
import type { encoder_layout } from './encoder_layout';
import { item_values } from './item_values';
import type { pool_statistics } from './pool_statistics';
import type { feature_row } from './feature_row';
import { CONTENT_BASES } from './feature_encoder_constants';
import { list_row_items } from './title_items';
import type { title_items_record } from './title_items_record';
import { UNFITTED_SCORE } from './feature_encoder_fit_constants';
import { base_source_of } from './base_sources';
import type { base_lookup } from './base_sources';
import { build_number_groups } from './number_groups';
import type { number_group } from './number_groups';
import { number_at } from './number_access';

/** What the algorithm filter takes out of the model. */
export interface algorithm_filter_choices {
  /** The model columns the user left out (filters.md section 4). */
  readonly excluded_features: readonly algorithm_feature_name[];
  /** The values the user included or excluded one by one. */
  readonly value_choices: readonly algorithm_filter_record[];
}

export interface feature_encoder_fit_input extends algorithm_filter_choices {
  readonly statistics: pool_statistics;
  /** Every listed title of the user (planning ones included), as feature rows. */
  readonly user_rows: readonly feature_row[];
  readonly user_scores: readonly number[];
  /** Positions in user_rows whose score the encoder is fitted on. */
  readonly train_positions: readonly number[];
  readonly score_maximum: number;
}

function train_only_scores(user_scores: readonly number[], train_positions: readonly number[]): Float64Array {
  const scores = new Float64Array(user_scores.length).fill(UNFITTED_SCORE);
  for (const position of train_positions) {
    scores[position] = number_at(user_scores, position);
  }
  return scores;
}

function content_group_of_base(
  group_name: string,
  base_name: content_base_column,
  lookup: base_lookup,
): content_group {
  return { group_name, base_name, ...base_source_of(base_name, lookup) };
}

/** The fitted encoder: turns a feature row into its model columns and into the shown content values. */
export class feature_encoder {
  readonly layout: encoder_layout;
  readonly feature_count: number;
  private readonly row_context: encoder_row_context;
  readonly content_groups: readonly content_group[];
  /** One ranked group per number column that has a clustering with a cut; the shown contents of a row do not read them. */
  readonly number_groups: readonly number_group[];

  constructor(layout: encoder_layout, row_context: encoder_row_context, content_groups: readonly content_group[], number_groups: readonly number_group[]) {
    this.layout = layout;
    this.feature_count = layout.feature_names.length;
    this.row_context = row_context;
    this.content_groups = content_groups;
    this.number_groups = number_groups;
  }

  encode_row_into(row: feature_row, target: Float64Array): void {
    encode_row(this.row_context, row, target);
  }

  does_contribute(base_name: string, key: affinity_key): boolean {
    return this.layout.does_contribute(base_name, key);
  }
  contents_of_row(row: feature_row, max_score: number): row_contents {
    return list_row_contents(this.content_groups, row, max_score);
  }

  items_of_row(row: feature_row): title_items_record {
    const { content_groups, number_groups } = this;
    return list_row_items({ bases: this.layout.bases, clusters: this.row_context.clusters, content_groups, number_groups }, row);
  }
}

export function fit_feature_encoder(input: feature_encoder_fit_input): feature_encoder {
  const { statistics, user_rows, user_scores, train_positions, score_maximum } = input;
  const layout = build_layout(collect_vocabularies(user_rows, statistics.clusters), excluded_base_names(input.excluded_features), input.value_choices);
  const evidence = collect_list_evidence(
    statistics,
    user_rows.map((row) => row.media_id),
    train_only_scores(user_scores, train_positions),
    score_maximum,
  );
  const values_per_base = statistics.entries_per_base.map((entries) => new item_values(entries, evidence));
  const row_context = build_encoder_row_context(layout, statistics.clusters, statistics.entries_per_base, values_per_base);
  const lookup: base_lookup = { layout, entries_per_base: statistics.entries_per_base, values_per_base };
  const content_groups = Object.entries(CONTENT_BASES).map(([group_name, base_name]) => content_group_of_base(group_name, base_name, lookup));
  const number_groups = build_number_groups(statistics.clusters, lookup);
  return new feature_encoder(layout, row_context, content_groups, number_groups);
}
