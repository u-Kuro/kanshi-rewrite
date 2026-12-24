import { describe, expect, it } from 'vitest';
import { MEDIA_TYPE, UNRECOGNIZED_ENUM_VALUE } from '../../../kernel';
import { find_media_type_badge_label_key } from './media_type_badge';

describe('media type badge', () => {
  it('names the anime badge from the AniList type', () => {
    expect(find_media_type_badge_label_key(MEDIA_TYPE.anime)).toBe('media_type_anime');
  });

  it('names the manga badge from the AniList type', () => {
    expect(find_media_type_badge_label_key(MEDIA_TYPE.manga)).toBe('media_type_manga');
  });

  it('gives no badge to a type that AniList adds later', () => {
    expect(find_media_type_badge_label_key(UNRECOGNIZED_ENUM_VALUE)).toBeNull();
  });
});
