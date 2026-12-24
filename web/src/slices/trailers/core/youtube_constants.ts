export const YOUTUBE_IFRAME_API_URL = 'https://www.youtube.com/iframe_api';
export const YOUTUBE_WATCH_URL_PREFIX = 'https://www.youtube.com/watch?v=';

/** Names that the YouTube IFrame Player API owns, so they keep its spelling. */
export const YOUTUBE_API_NAMES = {
  namespace: 'YT',
  ready_callback: 'onYouTubeIframeAPIReady',
  player_class: 'Player',
  video_id: 'videoId',
  player_variables: 'playerVars',
  on_error: 'onError',
  pause_video: 'pauseVideo',
} as const;

/** Inline playback, no unrelated videos at the end, English captions shown: as the old app had it. */
export const YOUTUBE_PLAYER_VARIABLES = { playsinline: 1, rel: 0, cc_load_policy: 1, cc_lang_pref: 'en' } as const;
