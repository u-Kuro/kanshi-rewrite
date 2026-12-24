import { describe, expect, it } from 'vitest';
import { TRAILER_SITE, MEDIA_FORMAT, MEDIA_RELEASE_STATUS, MEDIA_SEASON, MEDIA_TYPE, UNRECOGNIZED_ENUM_VALUE } from '../../../kernel';
import type { media_entry_record } from '../../catalog';
import { create_media_details_model, type media_details_model } from './media_details_model';
import { HIDDEN_MEDIA_MODE_HIDE_HIDDEN } from './media_filter_constants';
import { create_hidden_media_view } from './media_filter_hidden';
import { build_anilist_page_url } from './media_anilist_page_url';
import { make_details_record, make_studio, make_subject, make_tag, UNKNOWN_DATE } from './media_filter_subject_test_support';

const DETAILS_MEDIA_ID = 31;
const DETAILS_POPULARITY = 4321;
const DETAILS_COUNTRY = 'JP';
const SEASON_YEAR = 2024;
const SUNRISE_STUDIO = make_studio('Sunrise', true);
const BONES_STUDIO = make_studio('Bones', false);
const DETAILS_GENRES = ['Action', 'Drama'];
const DETAILS_TAG_RANK = 88;
const DETAILS_TAGS = [make_tag('Isekai', DETAILS_TAG_RANK)];
const START_YEAR = 2023;
const END_YEAR = 2025;
const YEAR_SOURCES = [
  { source_name: 'the season', season_year: SEASON_YEAR, start_year: START_YEAR, end_year: END_YEAR, shown_year: SEASON_YEAR },
  { source_name: 'the start date', season_year: null, start_year: START_YEAR, end_year: END_YEAR, shown_year: START_YEAR },
  { source_name: 'the end date', season_year: null, start_year: null, end_year: END_YEAR, shown_year: END_YEAR },
  { source_name: 'no date at all', season_year: null, start_year: null, end_year: null, shown_year: null },
];

function details_of(entry_overrides: Partial<media_entry_record>): media_details_model {
  const hidden_view = create_hidden_media_view(HIDDEN_MEDIA_MODE_HIDE_HIDDEN, []);
  return create_media_details_model(make_subject({ media_id: DETAILS_MEDIA_ID, ...entry_overrides }), hidden_view, null);
}

describe('media details model', () => {
  it('carries the popularity, format, country and season of the entry', () => {
    const details = details_of({
      popularity: DETAILS_POPULARITY,
      format: MEDIA_FORMAT.tv_short,
      country_of_origin: DETAILS_COUNTRY,
      season: MEDIA_SEASON.fall,
    });
    expect(details).toMatchObject({
      popularity: DETAILS_POPULARITY,
      format_label_key: 'media_format_tv_short',
      country_of_origin: DETAILS_COUNTRY,
      season_label_key: 'media_season_fall',
    });
  });

  it('carries the release status label, each studio once and the genres of the entry', () => {
    const details = details_of({ release_status: MEDIA_RELEASE_STATUS.hiatus, studios: [SUNRISE_STUDIO, BONES_STUDIO, SUNRISE_STUDIO], genres: DETAILS_GENRES });
    expect(details).toMatchObject({ release_status_label_key: 'media_release_status_hiatus', studio_names: ['Sunrise', 'Bones'], genre_names: DETAILS_GENRES });
  });

  it('carries the tags and the AniList page built from the type and the id', () => {
    const details = details_of({ type: MEDIA_TYPE.manga, tags: DETAILS_TAGS });
    expect(details.tags).toEqual(DETAILS_TAGS);
    expect(details.anilist_page_url).toBe(build_anilist_page_url(MEDIA_TYPE.manga, DETAILS_MEDIA_ID));
    expect(details_of({ type: UNRECOGNIZED_ENUM_VALUE }).anilist_page_url).toBeNull();
  });

  it.each(YEAR_SOURCES)('takes the year from $source_name', ({ season_year, start_year, end_year, shown_year }) => {
    const end_date = { ...UNKNOWN_DATE, year: end_year };
    const details = details_of({ season_year, start_date: { ...UNKNOWN_DATE, year: start_year }, end_date });
    expect(details.shown_year).toBe(shown_year);
  });

  it('has no format, season or release status label for a value AniList added later', () => {
    const details = details_of({ format: UNRECOGNIZED_ENUM_VALUE, season: UNRECOGNIZED_ENUM_VALUE, release_status: UNRECOGNIZED_ENUM_VALUE });
    expect(details.release_status_label_key).toBeNull();
    expect(details.format_label_key).toBeNull();
    expect(details.season_label_key).toBeNull();
  });
});

const BANNER_IMAGE_URL = 'https://example.test/banner.jpg';
const THUMBNAIL_URL = 'https://example.test/thumbnail.jpg';
const TRAILER_WITH_THUMBNAIL = { trailer_id: 'trailer', site: 'youtube', thumbnail: THUMBNAIL_URL } as const;

it.each([
  { source_name: 'the banner image first', banner_image: BANNER_IMAGE_URL, trailer: TRAILER_WITH_THUMBNAIL, banner_url: BANNER_IMAGE_URL },
  { source_name: 'else the trailer thumbnail', banner_image: null, trailer: TRAILER_WITH_THUMBNAIL, banner_url: THUMBNAIL_URL },
  { source_name: 'else nothing', banner_image: null, trailer: null, banner_url: null },
])('takes the banner from $source_name', ({ banner_image, trailer, banner_url }) => {
  const hidden_view = create_hidden_media_view(HIDDEN_MEDIA_MODE_HIDE_HIDDEN, []);
  const details_record = make_details_record(DETAILS_MEDIA_ID, { banner_image, trailer });
  expect(create_media_details_model(make_subject({ media_id: DETAILS_MEDIA_ID }), hidden_view, details_record).banner_url).toBe(banner_url);
});

it.each([
  { site: TRAILER_SITE.youtube, has_trailer: true },
  { site: TRAILER_SITE.dailymotion, has_trailer: false },
])('embeds a $site trailer: $has_trailer', ({ site, has_trailer }) => {
  const trailer = { trailer_id: 'embedded', site, thumbnail: null };
  const details = create_media_details_model(
    make_subject({ title: { romaji: 'Sora', english: null, native: null } }),
    create_hidden_media_view(HIDDEN_MEDIA_MODE_HIDE_HIDDEN, []),
    make_details_record(DETAILS_MEDIA_ID, { trailer }),
  );
  expect(details.trailer?.trailer_id).toBe(has_trailer ? trailer.trailer_id : undefined);
  expect(details.trailer?.search_url?.includes('Sora') ?? false).toBe(has_trailer);
});
