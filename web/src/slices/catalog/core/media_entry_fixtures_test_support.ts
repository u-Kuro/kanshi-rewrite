import { MEDIA_FORMAT, MEDIA_RELATION_TYPE, MEDIA_RELEASE_STATUS, MEDIA_SEASON, MEDIA_SOURCE, MEDIA_TYPE, TRAILER_SITE } from '../../../kernel';
import type { media_entry_record } from './media_entry_record';
import type { media_entry_details_record } from './media_entry_details_record';

const COWBOY_BEBOP_MEDIA_ID = 1;
const COWBOY_BEBOP_TITLE = 'Cowboy Bebop';
const PREMIERE_YEAR = 1998;
const PREMIERE_MONTH = 7;

/** One complete media (Cowboy Bebop) as the two strict records. The record tests and the adapter tests share these values, so none is written twice. */
export const SAMPLE_STUDIO = { name: 'Sunrise', is_main: true, is_animation_studio: true };

export const VALID_MEDIA_TRAILER: NonNullable<media_entry_details_record['trailer']> = {
  trailer_id: 'OhNwckCLzis',
  site: TRAILER_SITE.youtube,
  thumbnail: 'https://i.ytimg.com/vi/OhNwckCLzis/hqdefault.jpg',
};

export const VALID_MEDIA_ENTRY_RECORD: media_entry_record = {
  media_id: COWBOY_BEBOP_MEDIA_ID,
  updated_at: 1730016822,
  title: { romaji: COWBOY_BEBOP_TITLE, english: COWBOY_BEBOP_TITLE, native: null },
  type: MEDIA_TYPE.anime,
  format: MEDIA_FORMAT.television,
  release_status: MEDIA_RELEASE_STATUS.finished,
  source: MEDIA_SOURCE.original,
  weighted_score: 86,
  popularity: 367780,
  favourites: 23796,
  trending: 6173,
  id_mal: 1,
  is_licensed: true,
  country_of_origin: 'KR',
  start_date: { year: PREMIERE_YEAR, month: PREMIERE_MONTH, day: 23 },
  end_date: { year: 1999, month: PREMIERE_MONTH, day: null },
  season: MEDIA_SEASON.spring,
  season_year: PREMIERE_YEAR,
  episodes: 37,
  previous_aired_episode: 36,
  chapters: null,
  volumes: null,
  genres: ['Adventure', 'Sci-Fi'],
  tags: [{ name: 'Bounty Hunters', rank: 94, category: 'Setting-Universe' }],
  studios: [SAMPLE_STUDIO],
  relations: [{ relation_type: MEDIA_RELATION_TYPE.side_story, related_media_id: 7919 }],
  cover_image: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/1.jpg',
};

export const VALID_MEDIA_DETAILS_RECORD: media_entry_details_record = {
  media_id: COWBOY_BEBOP_MEDIA_ID,
  description: 'Enter a world in the distant future, where Bounty Hunters roam.',
  banner_image: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/1.jpg',
  trailer: VALID_MEDIA_TRAILER,
  duration: 27,
};
