import * as valibot from 'valibot';
import { finite_number_schema, safe_integer_at_least } from '../../../kernel';
import { RECOMMENDATION_LEVEL_VALUES } from './recommendation_levels';
import { MINIMUM_RECOMMENDATION_MEDIA_ID, RECOMMENDATION_SUMMARY_KEY } from './recommendation_storage_constants';

const REPEATED_RECOMMENDATION_MEDIA_MESSAGE = 'The recommendations hold one media id twice';

const model_number_or_null_schema = valibot.nullable(finite_number_schema);

/** What the model produced for one media. The media id is also the key. Titles, covers and the user's own status are joined in from other slices. */
export const recommendation_entry_record_schema = valibot.strictObject({
  media_id: safe_integer_at_least(MINIMUM_RECOMMENDATION_MEDIA_ID),
  predicted_score: finite_number_schema,
  adjusted_score: finite_number_schema,
  recommendation_level: valibot.picklist(RECOMMENDATION_LEVEL_VALUES),
});
export type recommendation_entry_record = valibot.InferOutput<typeof recommendation_entry_record_schema>;

function has_repeated_media_id(entry_records: recommendation_entry_record[]): boolean {
  const seen_media_ids = new Set<number>();
  return entry_records.some((entry_record) => {
    const was_seen = seen_media_ids.has(entry_record.media_id);
    seen_media_ids.add(entry_record.media_id);
    return was_seen;
  });
}

export const recommendation_entry_records_schema = valibot.pipe(
  valibot.array(recommendation_entry_record_schema),
  valibot.check((entry_records) => !has_repeated_media_id(entry_records), REPEATED_RECOMMENDATION_MEDIA_MESSAGE),
);

const recommendation_summary_fields = {
  weighted_score_mode: model_number_or_null_schema,
  anime_popularity_mode: model_number_or_null_schema,
  manga_popularity_mode: model_number_or_null_schema,
  novel_popularity_mode: model_number_or_null_schema,
  /** The model's error in percent; null when the general fallback was used instead of a trained model. */
  recommendation_error: model_number_or_null_schema,
};

/** What a caller hands over for the one summary record of a run. */
export const recommendation_summary_input_schema = valibot.strictObject(recommendation_summary_fields);
export type recommendation_summary_input = valibot.InferOutput<typeof recommendation_summary_input_schema>;

/** The summary record as stored: the input plus its fixed key. */
export const recommendation_summary_record_schema = valibot.strictObject({
  summary_key: valibot.literal(RECOMMENDATION_SUMMARY_KEY),
  ...recommendation_summary_fields,
});
export type recommendation_summary_record = valibot.InferOutput<typeof recommendation_summary_record_schema>;
