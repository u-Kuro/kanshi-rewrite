import { MEDIA_FORMAT, MEDIA_RELEASE_STATUS, MEDIA_SEASON, UNRECOGNIZED_ENUM_VALUE } from '../../../kernel';
import type { label_key } from '../../../kernel';
import type { media_entry_record } from '../../catalog';
import { MANGA_LABEL_KEY } from './media_type_badge';

type media_format_text = NonNullable<media_entry_record['format']>;
type media_season_text = NonNullable<media_entry_record['season']>;
type media_release_status_text = NonNullable<media_entry_record['release_status']>;

const LABEL_KEY_BY_MEDIA_FORMAT: Readonly<Record<media_format_text, label_key | null>> = {
  [MEDIA_FORMAT.television]: 'media_format_tv',
  [MEDIA_FORMAT.tv_short]: 'media_format_tv_short',
  [MEDIA_FORMAT.movie]: 'media_format_movie',
  [MEDIA_FORMAT.special]: 'media_format_special',
  [MEDIA_FORMAT.ova]: 'media_format_ova',
  [MEDIA_FORMAT.ona]: 'media_format_ona',
  [MEDIA_FORMAT.music]: 'media_format_music',
  [MEDIA_FORMAT.manga]: MANGA_LABEL_KEY,
  [MEDIA_FORMAT.novel]: 'media_format_novel',
  [MEDIA_FORMAT.one_shot]: 'media_format_one_shot',
  [UNRECOGNIZED_ENUM_VALUE]: null,
};

const LABEL_KEY_BY_MEDIA_SEASON: Readonly<Record<media_season_text, label_key | null>> = {
  [MEDIA_SEASON.winter]: 'media_season_winter',
  [MEDIA_SEASON.spring]: 'media_season_spring',
  [MEDIA_SEASON.summer]: 'media_season_summer',
  [MEDIA_SEASON.fall]: 'media_season_fall',
  [UNRECOGNIZED_ENUM_VALUE]: null,
};

const LABEL_KEY_BY_MEDIA_RELEASE_STATUS: Readonly<Record<media_release_status_text, label_key | null>> = {
  [MEDIA_RELEASE_STATUS.finished]: 'media_release_status_finished',
  [MEDIA_RELEASE_STATUS.releasing]: 'media_release_status_releasing',
  [MEDIA_RELEASE_STATUS.not_yet_released]: 'media_release_status_not_yet_released',
  [MEDIA_RELEASE_STATUS.cancelled]: 'media_release_status_cancelled',
  [MEDIA_RELEASE_STATUS.hiatus]: 'media_release_status_hiatus',
  [UNRECOGNIZED_ENUM_VALUE]: null,
};

/** The label of one format, or null when the entry has none or AniList added one that has no label yet. */
export function find_media_format_label_key(media_format: media_entry_record['format']): label_key | null {
  return media_format === null ? null : LABEL_KEY_BY_MEDIA_FORMAT[media_format];
}

/** The label of one season, or null when the entry has none or AniList added one that has no label yet. */
export function find_media_season_label_key(media_season: media_entry_record['season']): label_key | null {
  return media_season === null ? null : LABEL_KEY_BY_MEDIA_SEASON[media_season];
}

/** The label of one release status, or null when the entry has none or AniList added one that has no label yet. */
export function find_media_release_status_label_key(media_release_status: media_entry_record['release_status']): label_key | null {
  return media_release_status === null ? null : LABEL_KEY_BY_MEDIA_RELEASE_STATUS[media_release_status];
}
