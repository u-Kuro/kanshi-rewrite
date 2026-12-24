import { LABEL_TEXTS } from '../../web/src/kernel/labels/label_texts.ts';
import { INITIAL_DATA_RECORD_KINDS } from '../../web/src/slices/catalog/core/initial_data_constants.ts';
import { MILLISECONDS_PER_SECOND } from '../../web/src/kernel/time/time_constants.ts';
import { TRAILER_VIEW_CLASS_NAMES } from '../../web/src/slices/trailers/ui/trailer_view_constants.ts';
import { WEB_APP_ADDRESSES } from '../../web/src/kernel/web_addresses/web_app_addresses.ts';
import { MEDIA_GRID_CLASS_NAMES } from '../../web/src/slices/media_list/ui/media_grid_constants.ts';

export { INITIAL_DATA_RECORD_KINDS, MILLISECONDS_PER_SECOND };
export const APP_ADDRESS = WEB_APP_ADDRESSES.vercel;
/** The key under which a GraphQL answer carries its result. */
export const ANSWER_KEY = 'data';
export const ANILIST_API_HOST = 'graphql.anilist.co';
export const BUILT_APP_FOLDER = new URL('../../web/dist/', import.meta.url);
export const MEDIA_ENTRY_FIXTURE = new URL('../../contracts/fixtures/media_entry_record.json', import.meta.url);
/** Set to 1 on a machine that can reach YouTube: the trailer step then runs, in a visible window. */
export const REAL_YOUTUBE_VARIABLE = 'SMOKE_REAL_YOUTUBE';
export const REAL_YOUTUBE_ENABLED = '1';
export const YOUTUBE_HOSTS = ['youtube.com', 'ytimg.com', 'googlevideo.com', 'gstatic.com', 'google.com', 'ggpht.com'];
/** The video of YouTube's own player examples, so it is public and may be embedded. */
export const TRAILER_VIDEO_ID = 'M7lc1UVf-VE';
export const TRAILER_FRAME_SELECTOR = `.${TRAILER_VIEW_CLASS_NAMES.player} iframe`;
export const YOUTUBE_PLAYER_SELECTOR = '.html5-video-player';
/** YouTube reports a video it will not embed shortly after the player appears, and the app then removes the player. */
export const TRAILER_SETTLE_MILLISECONDS = 5_000;
export const CATALOG_FILE_NAME = 'initial_data.gzip';
export const INDEX_FILE_NAME = 'index.html';
export const FIXTURE_ENTRY_COUNT = 60;
export const STEP_TIMEOUT_MILLISECONDS = 30_000;
export const LONG_PRESS_MILLISECONDS = 900;
export const CARD_SELECTOR = `.${MEDIA_GRID_CLASS_NAMES.card_open}`;
export const OPEN_DIALOG_SELECTOR = 'dialog[open]';
export const STATUS_SELECTOR = '[role="status"]';
export const UPDATE_NOW_TEXT = LABEL_TEXTS.update_now;
export const CLOSE_TEXT = LABEL_TEXTS.close_action;
export const NOT_FOUND_STATUS = 404;
export const CONTENT_TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm' };
export const UPDATE_FAILED_TEXT = LABEL_TEXTS.update_failed;
export const OPERATION_NAME_PATTERN = /query (\w+)/;
export const ANILIST_SITE_HOST = 'anilist.co';
export const SIGNED_IN_ADDRESS = `${APP_ADDRESS}#access_token=smoke-token&token_type=Bearer&expires_in=31536000`;
export const VIEWER_NAME = 'smoke_viewer';
export const SIGN_IN_TEXT = LABEL_TEXTS.sign_in;
export const LISTED_ENTRY_COUNT = 40;
export const SCORE_STEPS = [45, 55, 65, 70, 75, 80, 90];
const EMPTY_ANILIST_PAGE = { pageInfo: { hasNextPage: false }, media: [], airingSchedules: [] };
const listed_entries = Array.from({ length: LISTED_ENTRY_COUNT }, (_, entry_index) => ({
  media: { id: entry_index + 1 },
  progress: 1,
  progressVolumes: null,
  score: SCORE_STEPS[entry_index % SCORE_STEPS.length],
  status: 'COMPLETED',
}));
const answer_user_list = ({ mediaType: media_type }) => ({
  MediaListCollection: {
    hasNextChunk: false,
    lists: [{ isCustomList: false, entries: media_type === 'ANIME' ? listed_entries : [] }],
    user: { updatedAt: 1 },
  },
});
/** The data part of each answer by operation name; the fixture entries were all changed at time zero. */
export const ANILIST_ANSWERS = {
  LatestChange: () => ({ Page: { media: [{ updatedAt: 0 }] } }),
  HighestMediaId: () => ({ Page: { media: [{ id: FIXTURE_ENTRY_COUNT }] } }),
  Viewer: () => ({ Viewer: { id: 1, name: VIEWER_NAME } }),
  UserList: answer_user_list,
  UserUpdatedAt: () => ({ User: { updatedAt: 1 } }),
};
export const answer_empty_page = () => ({ Page: EMPTY_ANILIST_PAGE });
export const FIRST_FAILURE_STATUS = 400;
