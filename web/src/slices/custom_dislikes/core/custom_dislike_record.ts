import * as valibot from 'valibot';
import { filter_condition_schema } from '../../../kernel';
import { CUSTOM_DISLIKE_FIELD_KINDS, CUSTOM_DISLIKE_FIELD_NAMES } from './custom_dislike_fields';
import { CUSTOM_DISLIKE_STRENGTHS } from './custom_dislike_strengths';

const KIND_MISMATCH_MESSAGE = 'The condition kind does not belong to the field';

/** One custom dislike as stored: the field it targets (also its key, so a field has one dislike), how firmly it removes a title (D139) and the condition that marks a title. */
export const custom_dislike_record_schema = valibot.pipe(
  valibot.strictObject({
    field_name: valibot.picklist(CUSTOM_DISLIKE_FIELD_NAMES),
    strength: valibot.picklist(CUSTOM_DISLIKE_STRENGTHS),
    condition: filter_condition_schema,
  }),
  valibot.check(
    (candidate_record) => candidate_record.condition.condition_kind === CUSTOM_DISLIKE_FIELD_KINDS[candidate_record.field_name],
    KIND_MISMATCH_MESSAGE,
  ),
);

/** The whole stored set, as a backup holds it. */
export const custom_dislike_records_schema = valibot.array(custom_dislike_record_schema);

export type custom_dislike_record = valibot.InferOutput<typeof custom_dislike_record_schema>;
