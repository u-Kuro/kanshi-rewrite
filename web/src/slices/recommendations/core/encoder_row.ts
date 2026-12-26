import { ALGORITHM_FEATURES } from '../../algorithm_filter';
import { item_affinities, weights_of_base } from './encoder_items';
import type { band_affinity_source, item_code_source } from './encoder_items';
import { is_multi_base } from './encoder_layout';
import type { encoder_layout, value_block } from './encoder_layout';
import { AFFINITY_GROUPS, OVERALL_LEAVES, is_leaf_formula } from './feature_encoder_constants';
import type { affinity_formula } from './feature_encoder_constants';
import { combine_values } from './stat_combination';
import { COMBINATION_STATISTICS } from './stat_combination_constants';
import type { combination_statistic } from './stat_combination_constants';
import type { feature_row } from './feature_row';
import type { affinity_key, number_cluster } from './cluster_keys';
import { number_at } from './number_access';
import { row_keys } from './cluster_keys';

const UNKNOWN_VALUE = Number.NaN;
const NO_KEYS: readonly affinity_key[] = [];
const MISSING_BASE_MESSAGE = 'The encoder needs the pairs and the values of every base of the layout';

/** One affinity base as the row encoder reads it. */
export interface encoder_base {
  readonly base_name: string;
  readonly is_multi: boolean;
  /** The user left the base out of the model. */
  readonly is_excluded: boolean;
  /** The value columns of the base; null for a multi value base without columns (both studio fields). */
  readonly block: value_block | null;
  readonly entries: item_code_source;
  readonly values: band_affinity_source;
}

/** Everything encode_row needs besides the row, built once per fit. */
export interface encoder_row_context extends Pick<encoder_layout, 'number_positions' | 'group_positions' | 'does_contribute'> {
  readonly clusters: readonly number_cluster[];
  /** Where the affinity features start among the feature names. */
  readonly affinity_offset: number;
  readonly bases: readonly encoder_base[];
}

function required_at<element>(candidates: readonly element[], position: number): element {
  const found = candidates[position];
  if (found === undefined) {
    throw new Error(MISSING_BASE_MESSAGE);
  }
  return found;
}

/** Joins the layout with the pairs and the item values of each of its bases; throws when a base has none. */
export function build_encoder_row_context(
  layout: encoder_layout,
  clusters: readonly number_cluster[],
  entries_per_base: readonly item_code_source[],
  values_per_base: readonly band_affinity_source[],
): encoder_row_context {
  const bases = layout.bases.map(
    (base_name, base_position): encoder_base => ({
      base_name,
      is_multi: is_multi_base(base_position),
      is_excluded: layout.excluded_names.has(base_name),
      block: layout.blocks[base_position] ?? null,
      entries: required_at(entries_per_base, base_position),
      values: required_at(values_per_base, base_position),
    }),
  );
  return { clusters, affinity_offset: layout.affinity_offset, bases, number_positions: layout.number_positions, group_positions: layout.group_positions, does_contribute: layout.does_contribute };
}

/** No value: the block is missing, except relations (the title really has 0 of each type). */
function empty_block_value(keys: readonly affinity_key[], base_name: string): number {
  return keys.length > 0 || base_name === ALGORITHM_FEATURES.relations ? 0 : UNKNOWN_VALUE;
}

function set_value(target: Float64Array, index: number, value: number): void {
  target.fill(value, index, index + 1);
}

function write_value_block(
  target: Float64Array,
  block: value_block,
  keys: readonly affinity_key[],
  weights: readonly number[] | null,
  empty_value: number,
): void {
  target.fill(empty_value, block.offset, block.offset + block.positions.size);
  keys.forEach((key, key_position) => {
    const column_position = block.positions.get(key);
    if (column_position !== undefined) {
      set_value(target, block.offset + column_position, weights === null ? 1 : weights[key_position] ?? 1);
    }
  });
}

function combine_per_statistic(values: readonly number[]): readonly number[] {
  return COMBINATION_STATISTICS.map((statistic) => combine_values(values, statistic));
}

/**
 * One statistic of an affinity formula: a base gives its own value (NaN for a base that has none, for instance one whose clustering was dropped),
 * a list combines its members by the statistic (old evaluate).
 */
export function evaluate_formula(formula: affinity_formula, affinities: ReadonlyMap<string, readonly number[]>, statistic: combination_statistic): number {
  if (is_leaf_formula(formula)) {
    return affinities.get(formula)?.[COMBINATION_STATISTICS.indexOf(statistic)] ?? UNKNOWN_VALUE;
  }
  return combine_values(
    formula.map((member) => evaluate_formula(member, affinities, statistic)),
    statistic,
  );
}

function fed_members<member>(members: readonly member[], is_fed: readonly boolean[]): member[] {
  return members.flatMap((member, position) => (is_fed[position] ? [member] : []));
}

/** Writes the value columns of one base and returns its mean, min and max affinity. */
function encode_base(context: encoder_row_context, base: encoder_base, keys: readonly affinity_key[], row: feature_row, target: Float64Array): readonly number[] {
  const weights = weights_of_base(row, base.base_name);
  if (base.block !== null) {
    write_value_block(target, base.block, keys, weights, empty_block_value(keys, base.base_name));
  }
  const is_fed = keys.map((key) => context.does_contribute(base.base_name, key));
  const fed_weights = weights === null ? null : fed_members(weights, is_fed);
  return combine_per_statistic(item_affinities(base.entries, base.values, fed_members(keys, is_fed), fed_weights));
}

function group_statistics(affinities: ReadonlyMap<string, readonly number[]>): readonly (readonly number[])[] {
  return Object.values(AFFINITY_GROUPS).map((group) => COMBINATION_STATISTICS.map((statistic) => evaluate_formula(group, affinities, statistic)));
}

/** The overall mean, min and max: of the groups and of the leaves that have no group. */
function overall_statistics(groups: readonly (readonly number[])[], affinities: ReadonlyMap<string, readonly number[]>): readonly number[] {
  return COMBINATION_STATISTICS.map((statistic, statistic_position) => {
    const group_values = groups.map((group) => group[statistic_position] ?? UNKNOWN_VALUE);
    const leaf_values = OVERALL_LEAVES.map((leaf) => evaluate_formula(leaf, affinities, statistic));
    return combine_values([...group_values, ...leaf_values], statistic);
  });
}

/** Writes the features of one row into target, which has one slot per feature name of the layout (old encodeRow). */
export function encode_row(context: encoder_row_context, row: feature_row, target: Float64Array): void {
  target.set(context.number_positions.map((position) => number_at(row.numbers, position)));
  const keys_per_base = row_keys(row, context.clusters);
  const affinities = new Map<string, readonly number[]>();
  const base_values: number[] = [];
  context.bases.forEach((base, base_position) => {
    if (base.is_excluded) {
      return;
    }
    const statistics = encode_base(context, base, keys_per_base[base_position] ?? NO_KEYS, row, target);
    affinities.set(base.base_name, statistics);
    base_values.push(...(base.is_multi ? statistics : statistics.slice(0, 1)));
  });
  const groups = group_statistics(affinities);
  const kept_groups = context.group_positions.flatMap((position) => required_at(groups, position));
  target.set([...base_values, ...kept_groups, ...overall_statistics(groups, affinities)], context.affinity_offset);
}
