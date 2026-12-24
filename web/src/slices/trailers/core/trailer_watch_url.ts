import { YOUTUBE_WATCH_URL_PREFIX } from './youtube_constants';

/** The YouTube page that plays one trailer. */
export function build_trailer_watch_url(trailer_id: string): string {
  return `${YOUTUBE_WATCH_URL_PREFIX}${encodeURIComponent(trailer_id)}`;
}
