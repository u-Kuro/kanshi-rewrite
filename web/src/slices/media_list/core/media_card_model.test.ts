import { describe, expect, it } from 'vitest';
import { MEDIA_TYPE } from '../../../kernel';
import type { media_entry_record } from '../../catalog';
import { create_media_card_model } from './media_card_model';
import { HIDDEN_MEDIA_MODE_HIDE_HIDDEN } from './media_filter_constants';
import { create_hidden_media_view } from './media_filter_hidden';
import { make_subject, NO_TITLES } from './media_filter_subject_test_support';

const CARD_MEDIA_ID = 7;
const OTHER_MEDIA_ID = 8;
const CARD_SCORE = 83;
const CARD_COVER_URL = 'https://example.test/cover.png';
const ENGLISH_TITLE = 'English title';
const ROMAJI_TITLE = 'Romaji title';
const NATIVE_TITLE = 'Native title';
const NO_HIDDEN_VIEW = create_hidden_media_view(HIDDEN_MEDIA_MODE_HIDE_HIDDEN, []);

function shown_title_of(title: media_entry_record['title']): string | null {
  return create_media_card_model(make_subject({ media_id: CARD_MEDIA_ID, title }), NO_HIDDEN_VIEW).shown_title;
}

describe('media card model', () => {
  it('shows the English title first, then romaji, then native, then none', () => {
    expect(shown_title_of({ romaji: ROMAJI_TITLE, english: ENGLISH_TITLE, native: NATIVE_TITLE })).toBe(ENGLISH_TITLE);
    expect(shown_title_of({ ...NO_TITLES, romaji: ROMAJI_TITLE, native: NATIVE_TITLE })).toBe(ROMAJI_TITLE);
    expect(shown_title_of({ ...NO_TITLES, native: NATIVE_TITLE })).toBe(NATIVE_TITLE);
    expect(shown_title_of(NO_TITLES)).toBeNull();
  });

  it('carries the id, cover, type badge and score of the entry', () => {
    const card = create_media_card_model(
      make_subject({ media_id: CARD_MEDIA_ID, cover_image: CARD_COVER_URL, type: MEDIA_TYPE.manga, weighted_score: CARD_SCORE }),
      NO_HIDDEN_VIEW,
    );
    expect(card).toMatchObject({
      media_id: CARD_MEDIA_ID,
      cover_image_url: CARD_COVER_URL,
      type_badge_label_key: 'media_type_manga',
      weighted_score: CARD_SCORE,
    });
  });

  it('marks a card hidden only in the category that hides it', () => {
    const subject = make_subject({ media_id: CARD_MEDIA_ID });
    const hiding_view = create_hidden_media_view(HIDDEN_MEDIA_MODE_HIDE_HIDDEN, [CARD_MEDIA_ID]);
    const other_view = create_hidden_media_view(HIDDEN_MEDIA_MODE_HIDE_HIDDEN, [OTHER_MEDIA_ID]);
    expect(create_media_card_model(subject, hiding_view).is_hidden_in_category).toBe(true);
    expect(create_media_card_model(subject, other_view).is_hidden_in_category).toBe(false);
  });
});
