import type { algorithm_filter_record } from '../../algorithm_filter';
import type { affinity_key } from './cluster_keys';

/** Whether one value of one affinity base is fed to the model. */
export type contribution_test = (base_name: string, key: affinity_key) => boolean;

interface chosen_value_sets {
  readonly included_values: ReadonlySet<string>;
  readonly excluded_values: ReadonlySet<string>;
}

/** A value is not fed when its whole base left the model, when it is excluded, or when its feature is narrowed to other values. */
export function contribution_test_of(excluded_names: ReadonlySet<string>, value_choices: readonly algorithm_filter_record[]): contribution_test {
  const choices_of_base = new Map<string, chosen_value_sets>(
    value_choices.map((record) => [
      record.feature_name,
      { included_values: new Set(record.included_values), excluded_values: new Set(record.excluded_values) },
    ]),
  );
  return (base_name, key) => {
    if (excluded_names.has(base_name)) {
      return false;
    }
    const choices = choices_of_base.get(base_name);
    if (choices === undefined) {
      return true;
    }
    const value_name = String(key);
    const is_within_narrowing = choices.included_values.size === 0 || choices.included_values.has(value_name);
    return is_within_narrowing && !choices.excluded_values.has(value_name);
  };
}
