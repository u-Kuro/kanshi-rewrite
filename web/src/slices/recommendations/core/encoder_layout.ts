import type { algorithm_filter_record } from '../../algorithm_filter';
import { contribution_test_of } from './value_contribution';
import type { contribution_test } from './value_contribution';
import { row_keys } from './cluster_keys';
import type { affinity_key, number_cluster } from './cluster_keys';
import { CATEGORICAL_COLUMNS, MULTI_VALUE_COLUMNS, NUMBER_COLUMNS, VALUE_COLUMNS } from './feature_constants';
import {
  AFFINITY_GROUPS,
  AFFINITY_GROUP_NAMES,
  AFFINITY_NAME_SUFFIX,
  FEATURE_NAME_SEPARATOR,
  UNSAFE_NAME_CHARACTERS,
  VALUE_NAME_SEPARATOR,
} from './feature_encoder_constants';
import { is_formula_excluded } from './feature_exclusions';
import type { feature_row } from './feature_row';
import { COMBINATION_STATISTICS } from './stat_combination_constants';

const FIRST_MULTI_BASE_POSITION = CATEGORICAL_COLUMNS.length;
const FIRST_CLUSTER_BASE_POSITION = FIRST_MULTI_BASE_POSITION + MULTI_VALUE_COLUMNS.length;
const VALUE_COLUMN_NAMES: ReadonlySet<string> = new Set<string>(VALUE_COLUMNS);

/** The keys that the titles have for one affinity base. */
export interface base_vocabulary {
  readonly base_name: string;
  readonly keys: ReadonlySet<affinity_key>;
}

interface growing_vocabulary {
  readonly base_name: string;
  readonly keys: Set<affinity_key>;
}

/** The value columns of one base: where they start among the feature names and the position of each value. */
export interface value_block {
  readonly offset: number;
  readonly positions: ReadonlyMap<affinity_key, number>;
}

/** Which feature stands where (old layout()). */
export interface encoder_layout {
  readonly bases: readonly string[];
  /** The block of each base; null for a multi value base without columns (both studio fields). */
  readonly blocks: readonly (value_block | null)[];
  readonly feature_names: readonly string[];
  /** Where the affinity features start among the feature names. */
  readonly affinity_offset: number;
  /** The bases the user left out of the model. */
  readonly excluded_names: ReadonlySet<string>;
  readonly does_contribute: contribution_test;
  /** Where the number columns that stay stand in the numbers of a row. */
  readonly number_positions: readonly number[];
  /** Where the groups that stay stand among AFFINITY_GROUPS. */
  readonly group_positions: readonly number[];
}

export function is_multi_base(base_position: number): boolean {
  return base_position >= FIRST_MULTI_BASE_POSITION && base_position < FIRST_CLUSTER_BASE_POSITION;
}

/** The affinity bases in order: the categories, then the multi values, then the clusterings of the pool. */
function affinity_bases(clusters: readonly number_cluster[]): readonly string[] {
  return [...CATEGORICAL_COLUMNS, ...MULTI_VALUE_COLUMNS, ...clusters.map((cluster) => cluster.name)];
}

function add_keys(vocabulary: growing_vocabulary | undefined, keys: readonly affinity_key[]): void {
  for (const key of keys) {
    vocabulary?.keys.add(key);
  }
}

/** Every key that any of the rows has, per base (old vocabulary loop of fit). */
export function collect_vocabularies(rows: readonly feature_row[], clusters: readonly number_cluster[]): readonly base_vocabulary[] {
  const vocabularies: readonly growing_vocabulary[] = affinity_bases(clusters).map((base_name) => ({ base_name, keys: new Set<affinity_key>() }));
  for (const row of rows) {
    for (const [base_position, keys] of row_keys(row, clusters).entries()) {
      add_keys(vocabularies[base_position], keys);
    }
  }
  return vocabularies;
}

function compare_as_numbers(left: affinity_key, right: affinity_key): number {
  return Number(left) - Number(right);
}

function compare_as_texts(left: affinity_key, right: affinity_key): number {
  const left_text = String(left);
  const right_text = String(right);
  if (left_text === right_text) {
    return 0;
  }
  return left_text < right_text ? -1 : 1;
}

/** The keys of a base in column order: the cluster positions numerically, everything else as text. */
function sorted_keys(keys: ReadonlySet<affinity_key>, base_position: number): readonly affinity_key[] {
  return [...keys].sort(base_position >= FIRST_CLUSTER_BASE_POSITION ? compare_as_numbers : compare_as_texts);
}

function value_feature_name(base_name: string, key: affinity_key): string {
  return [base_name, String(key)].join(VALUE_NAME_SEPARATOR);
}

function single_affinity_name(base_name: string): string {
  return [base_name, AFFINITY_NAME_SUFFIX].join(FEATURE_NAME_SEPARATOR);
}

/** The mean, min and max affinity names of a multi value base or of a group, in statistic order. */
function statistic_affinity_names(owner_name: string): readonly string[] {
  return COMBINATION_STATISTICS.map((statistic) => [owner_name, statistic, AFFINITY_NAME_SUFFIX].join(FEATURE_NAME_SEPARATOR));
}

function base_affinity_names(base_name: string, base_position: number): readonly string[] {
  return is_multi_base(base_position) ? statistic_affinity_names(base_name) : [single_affinity_name(base_name)];
}

/** Replaces what XGBoost rejects and keeps the names unique by appending the separator until a name is new. */
function clean_feature_names(names: readonly string[]): readonly string[] {
  const seen_names = new Set<string>();
  return names.map((name) => {
    let clean_name = name.replace(UNSAFE_NAME_CHARACTERS, FEATURE_NAME_SEPARATOR);
    while (seen_names.has(clean_name)) {
      clean_name += FEATURE_NAME_SEPARATOR;
    }
    seen_names.add(clean_name);
    return clean_name;
  });
}

/** Lays out the features: the number columns, a value block per base, then the affinities of the bases, then those of the groups. What is excluded gets no column. */
export function build_layout(
  vocabularies: readonly base_vocabulary[],
  excluded_names: ReadonlySet<string> = new Set(),
  value_choices: readonly algorithm_filter_record[] = [],
): encoder_layout {
  const does_contribute = contribution_test_of(excluded_names, value_choices);
  const number_positions = NUMBER_COLUMNS.flatMap((column_name, position) => (excluded_names.has(column_name) ? [] : [position]));
  const names: string[] = NUMBER_COLUMNS.filter((column_name) => !excluded_names.has(column_name));
  const blocks: readonly (value_block | null)[] = vocabularies.map((vocabulary, base_position) => {
    if (excluded_names.has(vocabulary.base_name) || (is_multi_base(base_position) && !VALUE_COLUMN_NAMES.has(vocabulary.base_name))) {
      return null;
    }
    const keys = sorted_keys(vocabulary.keys, base_position).filter((key) => does_contribute(vocabulary.base_name, key));
    const positions = new Map(keys.map((key, key_position): [affinity_key, number] => [key, key_position]));
    const block = { offset: names.length, positions };
    names.push(...keys.map((key) => value_feature_name(vocabulary.base_name, key)));
    return block;
  });
  const affinity_offset = names.length;
  const bases = vocabularies.map((vocabulary) => vocabulary.base_name);
  names.push(...bases.flatMap((base_name, base_position) => (excluded_names.has(base_name) ? [] : base_affinity_names(base_name, base_position))));
  const group_entries = Object.entries(AFFINITY_GROUPS);
  const dropped_groups = new Set(group_entries.filter(([, formula]) => is_formula_excluded(formula, excluded_names)).map(([group_name]) => group_name));
  const group_positions = group_entries.flatMap(([group_name], position) => (dropped_groups.has(group_name) ? [] : [position]));
  names.push(...AFFINITY_GROUP_NAMES.filter((group_name) => !dropped_groups.has(group_name)).flatMap((group_name) => statistic_affinity_names(group_name)));
  return { bases, blocks, feature_names: clean_feature_names(names), affinity_offset, excluded_names, does_contribute, number_positions, group_positions };
}
