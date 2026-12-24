import * as valibot from 'valibot';
import { https_url_schema, non_empty_string_schema, safe_integer_at_least, TRAILER_SITE_VALUES } from '../../../kernel';
import { media_id_schema } from './catalog_record';
import { MINIMUM_DURATION_MINUTES } from './media_entry_constants';

const media_trailer_schema = valibot.strictObject({
  trailer_id: non_empty_string_schema,
  site: valibot.picklist(TRAILER_SITE_VALUES),
  thumbnail: valibot.nullable(https_url_schema),
});

/** The cold fields of one media, read only when its details popup opens. */
export const media_entry_details_record_schema = valibot.strictObject({
  media_id: media_id_schema,
  description: valibot.nullable(non_empty_string_schema),
  banner_image: valibot.nullable(https_url_schema),
  trailer: valibot.nullable(media_trailer_schema),
  duration: valibot.nullable(safe_integer_at_least(MINIMUM_DURATION_MINUTES)),
});
export type media_entry_details_record = valibot.InferOutput<typeof media_entry_details_record_schema>;

/** The facts of a detail record that has none. */
export const NO_MEDIA_DETAILS_FACTS = { description: null, banner_image: null, trailer: null, duration: null } as const;
