import type { media_entry_details_record } from '../../catalog';
import { MEDIA_TYPE } from '../../../kernel';
import { expect, it } from 'vitest';
import { MEDIA_FORMAT, MEDIA_RELEASE_STATUS, MEDIA_SEASON, resolve_label } from '../../../kernel';
import { make_details_record, make_studio, make_tag, NO_TITLES } from '../core/media_filter_subject_test_support';
import { MEDIA_DETAILS_CLASS_NAMES } from './media_details_constants';
import { press_footer_action, read_details_image_urls, read_details_link_urls, read_details_texts } from './media_details_body_test_support';
import { make_details } from './media_ui_test_support';

const SHOWN_MEDIA_ID = 22;
const HIDDEN_MEDIA_ID = 23;
const DETAILS_TITLE = 'Details title';
const DETAILS_SCORE = 64;
const DETAILS_SCORE_OUT_OF_TEN = '6.4';
const UNSCORED_VALUES = [null, 0];
const SHOWN_POPULARITIES = [
  [0, '0'],
  [999, '999'],
  [12345, '12.3K'],
] as const;
const DETAILS_COUNTRY = 'JP';
const DETAILS_ANILIST_PAGE_URL = 'https://anilist.co/anime/22';
const DETAILS_YEAR = 2024;

it('shows the title, the type badge and the score of the entry', () => {
  const stored_details = make_details({ media_id: SHOWN_MEDIA_ID, title: { ...NO_TITLES, english: DETAILS_TITLE }, weighted_score: DETAILS_SCORE });
  const details = { ...stored_details, type_badge_label_key: 'media_type_anime' } as const;
  expect(read_details_texts(details, MEDIA_DETAILS_CLASS_NAMES.title)).toEqual([DETAILS_TITLE]);
  expect(read_details_texts(details, MEDIA_DETAILS_CLASS_NAMES.type_badge)).toEqual([resolve_label('media_type_anime')]);
  expect(read_details_texts(details, MEDIA_DETAILS_CLASS_NAMES.score)).toEqual([`${resolve_label('media_score_mark')} ${DETAILS_SCORE_OUT_OF_TEN}`]);
});

it.each(UNSCORED_VALUES)('shows a ? for the score when the stored score is %s', (weighted_score) => {
  const details = make_details({ media_id: SHOWN_MEDIA_ID, weighted_score });
  expect(read_details_texts(details, MEDIA_DETAILS_CLASS_NAMES.score)).toEqual([`${resolve_label('media_score_mark')} ${resolve_label('media_score_missing')}`]);
});

it('offers Hide for an entry that is not hidden in the chosen category', () => {
  expect(read_details_texts(make_details({ media_id: SHOWN_MEDIA_ID }), MEDIA_DETAILS_CLASS_NAMES.footer_action)).toEqual([resolve_label('hide_entry')]);
});

it('offers Show for an entry that is hidden in the chosen category', () => {
  expect(read_details_texts(make_details({ media_id: HIDDEN_MEDIA_ID }, [HIDDEN_MEDIA_ID]), MEDIA_DETAILS_CLASS_NAMES.footer_action)).toEqual([
    resolve_label('show_entry'),
  ]);
});

it('reports the media id to on_hide only when Hide is pressed', () => {
  expect(press_footer_action(make_details({ media_id: SHOWN_MEDIA_ID }))).toEqual({ hidden_media_ids: [SHOWN_MEDIA_ID], shown_media_ids: [] });
});

it('reports the media id to on_show only when Show is pressed', () => {
  expect(press_footer_action(make_details({ media_id: HIDDEN_MEDIA_ID }, [HIDDEN_MEDIA_ID]))).toEqual({ hidden_media_ids: [], shown_media_ids: [HIDDEN_MEDIA_ID] });
});

it.each(SHOWN_POPULARITIES)('shows the popularity %s as %s', (popularity, shown_text) => {
  const details = make_details({ media_id: SHOWN_MEDIA_ID, popularity });
  expect(read_details_texts(details, MEDIA_DETAILS_CLASS_NAMES.popularity)).toEqual([shown_text]);
});

it('shows the format with its country and the season with its year', () => {
  const details = make_details({
    media_id: SHOWN_MEDIA_ID,
    format: MEDIA_FORMAT.movie,
    country_of_origin: DETAILS_COUNTRY,
    season: MEDIA_SEASON.winter,
    season_year: DETAILS_YEAR,
  });
  expect(read_details_texts(details, MEDIA_DETAILS_CLASS_NAMES.format)).toEqual([`${resolve_label('media_format_movie')} (${DETAILS_COUNTRY})`]);
  expect(read_details_texts(details, MEDIA_DETAILS_CLASS_NAMES.season)).toEqual([`${resolve_label('media_season_winter')} ${DETAILS_YEAR}`]);
});

it('shows N/A for a format and a season the entry does not have', () => {
  const details = make_details({ media_id: SHOWN_MEDIA_ID, format: null, country_of_origin: null, season: null, season_year: null });
  expect(read_details_texts(details, MEDIA_DETAILS_CLASS_NAMES.format)).toEqual([resolve_label('media_fact_missing')]);
  expect(read_details_texts(details, MEDIA_DETAILS_CLASS_NAMES.season)).toEqual([resolve_label('media_fact_missing')]);
});

it('shows the release status of the entry, or N/A when it has none', () => {
  const releasing = make_details({ media_id: SHOWN_MEDIA_ID, release_status: MEDIA_RELEASE_STATUS.releasing });
  expect(read_details_texts(releasing, MEDIA_DETAILS_CLASS_NAMES.release_status)).toEqual([resolve_label('media_release_status_releasing')]);
  const unknown = make_details({ media_id: SHOWN_MEDIA_ID, release_status: null });
  expect(read_details_texts(unknown, MEDIA_DETAILS_CLASS_NAMES.release_status)).toEqual([resolve_label('media_fact_missing')]);
});

it('lists the studios and genres of the entry as chips, and leaves the lists out when there are none', () => {
  const studio = make_studio('Sunrise', true);
  const listed = make_details({ media_id: SHOWN_MEDIA_ID, studios: [studio], genres: ['Action', 'Drama'] });
  expect(read_details_texts(listed, MEDIA_DETAILS_CLASS_NAMES.studio)).toEqual(['Sunrise']);
  expect(read_details_texts(listed, MEDIA_DETAILS_CLASS_NAMES.genre)).toEqual(['Action', 'Drama']);
  const empty = make_details({ media_id: SHOWN_MEDIA_ID, studios: [], genres: [] });
  expect(read_details_texts(empty, MEDIA_DETAILS_CLASS_NAMES.studios)).toEqual([]);
  expect(read_details_texts(empty, MEDIA_DETAILS_CLASS_NAMES.genres)).toEqual([]);
});

it('shows each tag with its rank in percent, and only the name for a tag without a rank', () => {
  const details = make_details({ media_id: SHOWN_MEDIA_ID, tags: [make_tag('Isekai', 88), make_tag('Magic', 0)] });
  expect(read_details_texts(details, MEDIA_DETAILS_CLASS_NAMES.tag)).toEqual(['Isekai | 88%', 'Magic']);
});

it('links the footer to the AniList page of the entry', () => {
  const details = { ...make_details({ media_id: SHOWN_MEDIA_ID }), anilist_page_url: DETAILS_ANILIST_PAGE_URL };
  expect(read_details_link_urls(details, MEDIA_DETAILS_CLASS_NAMES.footer_link)).toEqual([DETAILS_ANILIST_PAGE_URL]);
  expect(read_details_texts(details, MEDIA_DETAILS_CLASS_NAMES.footer_link)).toEqual([resolve_label('anilist_action')]);
});

it('has no AniList link for an entry whose page is not known', () => {
  const details = { ...make_details({ media_id: SHOWN_MEDIA_ID }), anilist_page_url: null };
  expect(read_details_link_urls(details, MEDIA_DETAILS_CLASS_NAMES.footer_link)).toEqual([]);
});

const RUN_TIME_CASES = [
  { duration_minutes: 24, shown_text: '24m' },
  { duration_minutes: 60, shown_text: '1h' },
  { duration_minutes: 90, shown_text: '1h 30m' },
] as const;

const VOLUME_CASES = [
  { volumes: 1, shown_text: '1 Vol' },
  { volumes: 12, shown_text: '12 Vols' },
] as const;

function read_record_texts(record_overrides: Partial<media_entry_details_record>, class_name: string): string[] {
  const details_record = make_details_record(SHOWN_MEDIA_ID, record_overrides);
  return read_details_texts(make_details({ media_id: SHOWN_MEDIA_ID }, [], details_record), class_name);
}

function read_run_time_texts(duration_minutes: number | null): string[] {
  return read_record_texts({ duration: duration_minutes }, MEDIA_DETAILS_CLASS_NAMES.length);
}

function read_volume_texts(volumes: number | null): string[] {
  return read_details_texts(make_details({ media_id: SHOWN_MEDIA_ID, type: MEDIA_TYPE.manga, volumes }), MEDIA_DETAILS_CLASS_NAMES.length);
}

it.each(RUN_TIME_CASES)('shows a run time of $duration_minutes minutes as $shown_text', ({ duration_minutes, shown_text }) => {
  expect(read_run_time_texts(duration_minutes)).toEqual([shown_text]);
});

it.each(VOLUME_CASES)('shows a manga of $volumes volumes as $shown_text', ({ volumes, shown_text }) => {
  expect(read_volume_texts(volumes)).toEqual([shown_text]);
});

it('leaves out the length when the entry has none', () => {
  expect([...read_run_time_texts(null), ...read_volume_texts(null)]).toEqual([]);
});

it('shows the description as text with its formatting applied', () => {
  expect(read_record_texts({ description: '<i>Bounty</i> hunters' }, MEDIA_DETAILS_CLASS_NAMES.description)).toEqual(['Bounty hunters']);
});

it('leaves out the description when the entry has none', () => {
  expect(read_record_texts({}, MEDIA_DETAILS_CLASS_NAMES.description)).toEqual([]);
});

const BANNER_URL = 'https://example.test/banner.jpg';

it.each([
  { record_name: 'a banner image', record_overrides: { banner_image: BANNER_URL }, image_urls: [BANNER_URL] },
  { record_name: 'no banner image and no trailer', record_overrides: {}, image_urls: [] },
])('shows the banner of an entry with $record_name', ({ record_overrides, image_urls }) => {
  const details = make_details({ media_id: SHOWN_MEDIA_ID }, [], make_details_record(SHOWN_MEDIA_ID, record_overrides));
  expect(read_details_image_urls(details, MEDIA_DETAILS_CLASS_NAMES.banner)).toEqual(image_urls);
});
