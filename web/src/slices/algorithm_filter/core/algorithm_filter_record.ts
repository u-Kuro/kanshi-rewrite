import * as valibot from 'valibot';
import { non_empty_string_schema } from '../../../kernel';
import { ALGORITHM_FEATURE_NAMES, VALUE_FEATURE_NAMES } from './algorithm_features';

export const algorithm_feature_name_schema = valibot.picklist(ALGORITHM_FEATURE_NAMES);
export const algorithm_feature_names_schema = valibot.array(algorithm_feature_name_schema);

export const VALUE_CHOICES = { included: 'included', excluded: 'excluded', ignored: 'ignored' } as const;
export type value_choice = (typeof VALUE_CHOICES)[keyof typeof VALUE_CHOICES];

const chosen_values_schema = valibot.array(non_empty_string_schema);

/**
 * The choices for one feature as stored: switched off whole, or narrowed to and/or without some of its values.
 * The feature name is also the key, so a feature has at most one record. A feature without a record is fed whole.
 */
export const algorithm_filter_record_schema = valibot.pipe(
  valibot.strictObject({
    feature_name: algorithm_feature_name_schema,
    is_excluded: valibot.boolean(),
    included_values: chosen_values_schema,
    excluded_values: chosen_values_schema,
  }),
  valibot.check(
    (record) => record.included_values.length + record.excluded_values.length === 0 || VALUE_FEATURE_NAMES.includes(record.feature_name),
    'Only a feature with named values can include or exclude values.',
  ),
);

/** The whole stored set of exclusions, as a backup holds it. */
export const algorithm_filter_records_schema = valibot.array(algorithm_filter_record_schema);

export type algorithm_filter_record = valibot.InferOutput<typeof algorithm_filter_record_schema>;

/** A record that names no values: the feature switched off whole, or (not excluded) the starting point of its value choices. */
export function filter_record_of(feature_name: algorithm_filter_record['feature_name'], is_excluded: boolean): algorithm_filter_record {
  return { feature_name, is_excluded, included_values: [], excluded_values: [] };
}
