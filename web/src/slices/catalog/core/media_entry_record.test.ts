import { VALID_MEDIA_ENTRY_RECORD, SAMPLE_STUDIO } from './media_entry_fixtures_test_support';
import { media_entry_record_schema } from './media_entry_record';
import { describe_media_record_suite } from './media_entry_test_support';

const ABOVE_MAXIMUM_WEIGHTED_SCORE = 101;
const NOT_A_MONTH = 13;
const ABOVE_MAXIMUM_TAG_RANK = 101;
const FRACTIONAL_EPISODE_COUNT = 1.5;
const NEGATIVE_POPULARITY = -1;

describe_media_record_suite({
  suite_name: 'media_entry_record_schema',
  schema: media_entry_record_schema,
  valid_record: VALID_MEDIA_ENTRY_RECORD,
  nullable_changes: {
    format: null,
    release_status: null,
    source: null,
    weighted_score: null,
    id_mal: null,
    is_licensed: null,
    country_of_origin: null,
    season: null,
    season_year: null,
    episodes: null,
    title: { romaji: null, english: null, native: null },
    start_date: { year: null, month: null, day: null },
  },
  rejected_cases: [
    { description: 'an unknown key', changes: { site_url: 'https://anilist.co/anime/1' } },
    { description: 'a text AniList weighted score', changes: { weighted_score: '86' } },
    { description: 'an AniList weighted score above the maximum', changes: { weighted_score: ABOVE_MAXIMUM_WEIGHTED_SCORE } },
    { description: 'a fractional episode count', changes: { episodes: FRACTIONAL_EPISODE_COUNT } },
    { description: 'a negative popularity', changes: { popularity: NEGATIVE_POPULARITY } },
    { description: 'a type outside anime and manga', changes: { type: 'BOOK' } },
    { description: 'a lowercase country code', changes: { country_of_origin: 'jp' } },
    { description: 'a month that does not exist', changes: { start_date: { year: 1998, month: NOT_A_MONTH, day: 1 } } },
    { description: 'a cover image without https', changes: { cover_image: 'http://example.com/cover.jpg' } },
    { description: 'an unknown relation type', changes: { relations: [{ relation_type: 'FRIEND', related_media_id: 5 }] } },
    { description: 'a tag rank above the maximum', changes: { tags: [{ name: 'Space', rank: ABOVE_MAXIMUM_TAG_RANK, category: 'Setting' }] } },
    {
      description: 'a studio with an unknown key',
      changes: { studios: [{ ...SAMPLE_STUDIO, site_url: 'x' }] },
    },
  ],
});
