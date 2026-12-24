import type { label_key } from '../../../kernel';
import type { media_entry_record } from '../../catalog';
import type { media_filter_subject } from './media_filter_subject';
import { is_media_hidden_in_view } from './media_filter_hidden';
import type { hidden_media_view } from './media_filter_hidden';
import { find_media_type_badge_label_key } from './media_type_badge';

/** What one card of the media grid shows, read from the stored entry. How it looks, and what a card without a title shows, is the ui's job. */
export interface media_card_model {
  readonly media_id: number;
  readonly shown_title: string | null;
  readonly cover_image_url: string;
  readonly type_badge_label_key: label_key | null;
  readonly weighted_score: number | null;
  readonly is_hidden_in_category: boolean;
}

/** The old app showed the English title first, then romaji, then native. */
function pick_shown_title(title: media_entry_record['title']): string | null {
  return title.english ?? title.romaji ?? title.native;
}

export function create_media_card_model(subject: media_filter_subject, hidden_view: hidden_media_view): media_card_model {
  const { entry } = subject;
  return {
    media_id: entry.media_id,
    shown_title: pick_shown_title(entry.title),
    cover_image_url: entry.cover_image,
    type_badge_label_key: find_media_type_badge_label_key(entry.type),
    weighted_score: entry.weighted_score,
    is_hidden_in_category: is_media_hidden_in_view(hidden_view, entry.media_id),
  };
}
