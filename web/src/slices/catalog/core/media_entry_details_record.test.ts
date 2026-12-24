import { VALID_MEDIA_DETAILS_RECORD } from './media_entry_fixtures_test_support';
import { media_entry_details_record_schema, NO_MEDIA_DETAILS_FACTS } from './media_entry_details_record';
import { describe_media_record_suite } from './media_entry_test_support';

const ZERO_MINUTES_DURATION = 0;

describe_media_record_suite({
  suite_name: 'media_entry_details_record_schema',
  schema: media_entry_details_record_schema,
  valid_record: VALID_MEDIA_DETAILS_RECORD,
  nullable_changes: NO_MEDIA_DETAILS_FACTS,
  rejected_cases: [
    { description: 'an unknown key', changes: { episodes: 26 } },
    { description: 'a numeric description', changes: { description: 5 } },
    { description: 'an empty description', changes: { description: '' } },
    { description: 'a banner image without https', changes: { banner_image: 'http://example.com/banner.jpg' } },
    { description: 'a zero duration', changes: { duration: ZERO_MINUTES_DURATION } },
    { description: 'a trailer site that is not known', changes: { trailer: { trailer_id: 'abc', site: 'vimeo', thumbnail: null } } },
  ],
});
