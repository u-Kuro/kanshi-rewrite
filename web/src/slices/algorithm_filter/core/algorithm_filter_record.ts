import * as valibot from 'valibot';
import { ALGORITHM_FEATURE_NAMES } from './algorithm_features';

export const algorithm_feature_name_schema = valibot.picklist(ALGORITHM_FEATURE_NAMES);
export const algorithm_feature_names_schema = valibot.array(algorithm_feature_name_schema);

/** One excluded feature as stored. The feature name is also the key, so a feature is excluded at most once. A feature without a record is included. */
export const algorithm_filter_record_schema = valibot.strictObject({ feature_name: algorithm_feature_name_schema });

/** The whole stored set of exclusions, as a backup holds it. */
export const algorithm_filter_records_schema = valibot.array(algorithm_filter_record_schema);

export type algorithm_filter_record = valibot.InferOutput<typeof algorithm_filter_record_schema>;
