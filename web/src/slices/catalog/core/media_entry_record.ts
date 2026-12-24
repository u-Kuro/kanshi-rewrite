import * as valibot from 'valibot';
import {
  MEDIA_FORMAT_VALUES,
  MEDIA_RELATION_TYPE_VALUES,
  MEDIA_RELEASE_STATUS_VALUES,
  MEDIA_SEASON_VALUES,
  MEDIA_SOURCE_VALUES,
  MEDIA_TYPE_VALUES,
  https_url_schema,
  non_empty_string_schema,
  safe_integer_at_least,
} from '../../../kernel';
import { media_id_schema } from './catalog_record';
import {
  COUNTRY_CODE_PATTERN,
  MAXIMUM_CALENDAR_DAY,
  MAXIMUM_CALENDAR_MONTH,
  MAXIMUM_WEIGHTED_SCORE,
  MAXIMUM_TAG_RANK,
  MINIMUM_CALENDAR_DAY,
  MINIMUM_CALENDAR_MONTH,
  MINIMUM_CALENDAR_YEAR,
  MINIMUM_EXTERNAL_MEDIA_ID,
  MINIMUM_WEIGHTED_SCORE,
  MINIMUM_TAG_RANK,
} from './media_entry_constants';
import {
  enum_or_unrecognized_schema,
  non_negative_count_schema,
  nullable_count_schema,
  safe_integer_between,
} from './media_entry_schema_helpers';

const nullable_title_schema = valibot.nullable(non_empty_string_schema);

const media_title_schema = valibot.strictObject({
  romaji: nullable_title_schema,
  english: nullable_title_schema,
  native: nullable_title_schema,
});

/** A date AniList may know only in part. A part it does not know is null. */
const fuzzy_date_schema = valibot.strictObject({
  year: valibot.nullable(safe_integer_at_least(MINIMUM_CALENDAR_YEAR)),
  month: valibot.nullable(safe_integer_between(MINIMUM_CALENDAR_MONTH, MAXIMUM_CALENDAR_MONTH)),
  day: valibot.nullable(safe_integer_between(MINIMUM_CALENDAR_DAY, MAXIMUM_CALENDAR_DAY)),
});

const media_tag_schema = valibot.strictObject({
  name: non_empty_string_schema,
  rank: safe_integer_between(MINIMUM_TAG_RANK, MAXIMUM_TAG_RANK),
  category: non_empty_string_schema,
});

const media_studio_schema = valibot.strictObject({
  name: non_empty_string_schema,
  is_main: valibot.boolean(),
  is_animation_studio: valibot.boolean(),
});

const media_relation_schema = valibot.strictObject({
  relation_type: enum_or_unrecognized_schema(MEDIA_RELATION_TYPE_VALUES),
  related_media_id: media_id_schema,
});

/** The hot fields of one media, the part every filter, sort and ranking reads. The cold fields live in media_entry_details_record. */
export const media_entry_record_schema = valibot.strictObject({
  media_id: media_id_schema,
  updated_at: non_negative_count_schema,
  title: media_title_schema,
  type: enum_or_unrecognized_schema(MEDIA_TYPE_VALUES),
  format: valibot.nullable(enum_or_unrecognized_schema(MEDIA_FORMAT_VALUES)),
  release_status: valibot.nullable(enum_or_unrecognized_schema(MEDIA_RELEASE_STATUS_VALUES)),
  source: valibot.nullable(enum_or_unrecognized_schema(MEDIA_SOURCE_VALUES)),
  weighted_score: valibot.nullable(safe_integer_between(MINIMUM_WEIGHTED_SCORE, MAXIMUM_WEIGHTED_SCORE)),
  popularity: non_negative_count_schema,
  favourites: non_negative_count_schema,
  trending: non_negative_count_schema,
  id_mal: valibot.nullable(safe_integer_at_least(MINIMUM_EXTERNAL_MEDIA_ID)),
  is_licensed: valibot.nullable(valibot.boolean()),
  country_of_origin: valibot.nullable(valibot.pipe(valibot.string(), valibot.regex(COUNTRY_CODE_PATTERN))),
  start_date: fuzzy_date_schema,
  end_date: fuzzy_date_schema,
  season: valibot.nullable(enum_or_unrecognized_schema(MEDIA_SEASON_VALUES)),
  season_year: valibot.nullable(safe_integer_at_least(MINIMUM_CALENDAR_YEAR)),
  episodes: nullable_count_schema,
  /** The number of the last episode AniList says has aired, null when it names none. */
  previous_aired_episode: nullable_count_schema,
  chapters: nullable_count_schema,
  volumes: nullable_count_schema,
  genres: valibot.array(non_empty_string_schema),
  tags: valibot.array(media_tag_schema),
  studios: valibot.array(media_studio_schema),
  relations: valibot.array(media_relation_schema),
  cover_image: https_url_schema,
});
export type media_entry_record = valibot.InferOutput<typeof media_entry_record_schema>;
