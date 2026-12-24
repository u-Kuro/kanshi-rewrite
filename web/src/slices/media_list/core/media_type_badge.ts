import { MEDIA_TYPE, UNRECOGNIZED_ENUM_VALUE } from '../../../kernel';
import type { label_key } from '../../../kernel';
import type { media_entry_record } from '../../catalog';

type media_type_text = media_entry_record['type'];

/** The one label of manga, shared by the type badge and the format fact. */
export const MANGA_LABEL_KEY: label_key = 'media_type_manga';

const BADGE_LABEL_KEY_BY_MEDIA_TYPE: Readonly<Record<media_type_text, label_key | null>> = {
  [MEDIA_TYPE.anime]: 'media_type_anime',
  [MEDIA_TYPE.manga]: MANGA_LABEL_KEY,
  [UNRECOGNIZED_ENUM_VALUE]: null,
};

/** The badge label of one media type. A type that AniList adds later gets no badge until a label is added for it. */
export function find_media_type_badge_label_key(media_type: media_type_text): label_key | null {
  return BADGE_LABEL_KEY_BY_MEDIA_TYPE[media_type];
}
