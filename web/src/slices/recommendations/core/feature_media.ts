import * as valibot from 'valibot';
import { finite_number_schema, integer_schema } from '../../../kernel';
import { MEDIA_TYPES } from './feature_constants';

const nullable_text_schema = valibot.nullable(valibot.string());
const nullable_number_schema = valibot.nullable(finite_number_schema);

const feature_tag_schema = valibot.strictObject({ name: valibot.string(), rank: finite_number_schema });
const feature_studio_schema = valibot.strictObject({ name: valibot.string(), is_main: valibot.boolean() });

/** What the feature row needs of one title. A later adapter turns a catalog media entry into this (D90). */
export const feature_media_schema = valibot.strictObject({
  media_id: integer_schema,
  media_type: valibot.picklist(MEDIA_TYPES),
  format: nullable_text_schema,
  season: nullable_text_schema,
  country: nullable_text_schema,
  release_status: nullable_text_schema,
  source: nullable_text_schema,
  weighted_score: nullable_number_schema,
  popularity: nullable_number_schema,
  favourites: nullable_number_schema,
  episodes: nullable_number_schema,
  chapters: nullable_number_schema,
  volumes: nullable_number_schema,
  duration: nullable_number_schema,
  start_year: nullable_number_schema,
  start_month: nullable_number_schema,
  start_day: nullable_number_schema,
  season_year: nullable_number_schema,
  genres: valibot.array(valibot.string()),
  tags: valibot.array(feature_tag_schema),
  studios: valibot.array(feature_studio_schema),
  relation_types: valibot.array(valibot.string()),
});
export type feature_media = valibot.InferOutput<typeof feature_media_schema>;
export type feature_tag = valibot.InferOutput<typeof feature_tag_schema>;
export type feature_studio = valibot.InferOutput<typeof feature_studio_schema>;
