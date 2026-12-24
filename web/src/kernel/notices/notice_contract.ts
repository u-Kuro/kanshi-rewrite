import * as valibot from 'valibot';
import { non_empty_string_schema } from '../contracts/contract_primitives';
import { NOTICE_OUTCOMES, NOTICE_SEVERITIES } from './notice_constants';

/** One message for the user. The cause names why it exists; a slice picks its own causes, the kernel gives them no meaning. */
export const notice_schema = valibot.strictObject({
  cause: non_empty_string_schema,
  message: non_empty_string_schema,
  severity: valibot.picklist(NOTICE_SEVERITIES),
});

export type notice = valibot.InferOutput<typeof notice_schema>;

export type notice_outcome = (typeof NOTICE_OUTCOMES)[number];
