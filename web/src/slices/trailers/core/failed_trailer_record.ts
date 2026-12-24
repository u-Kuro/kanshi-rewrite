import * as valibot from 'valibot';
import { non_empty_string_schema, safe_integer_at_least } from '../../../kernel';

export const failed_trailer_record_schema = valibot.strictObject({
  trailer_id: non_empty_string_schema,
  retry_after_ms: safe_integer_at_least(0),
});
