/** Names of the media entry fields that more than one slice refers to. Each name is written here once and imported everywhere else. */
export const MEDIA_FIELD_NAMES = {
  media_id: 'media_id',
  weighted_score: 'weighted_score',
  popularity: 'popularity',
  episodes: 'episodes',
  previous_aired_episode: 'previous_aired_episode',
  chapters: 'chapters',
  volumes: 'volumes',
  duration: 'duration',
  season_year: 'season_year',
  format: 'format',
  season: 'season',
  release_status: 'release_status',
  genres: 'genres',
  tags: 'tags',
  type: 'type',
  source: 'source',
  relations: 'relations',
  favourites: 'favourites',
  trending: 'trending',
  studios: 'studios',
} as const;

/** The languages a media title comes in. */
export const MEDIA_TITLE_FIELD_NAMES = { romaji: 'romaji', english: 'english', native: 'native' } as const;
