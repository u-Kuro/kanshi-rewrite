import { resolve_label } from '../../../kernel';
import type { media_card_model } from '../core/media_card_model';

/** The text shown for a fact the entry does not have. */
export function resolve_missing_fact_text(): string {
  return resolve_label('media_fact_missing');
}

/** The card shows the title, or the N/A label when the entry has no title at all. */
export function format_card_title(card: media_card_model): string {
  return card.shown_title ?? resolve_missing_fact_text();
}

/** The badge text of the AniList type, or undefined when the type is not one the app names. */
export function format_card_type_badge(card: media_card_model): string | undefined {
  return card.type_badge_label_key === null ? undefined : resolve_label(card.type_badge_label_key);
}

/** The score as plain text, or undefined when the entry has no score. */
export function format_card_score(card: media_card_model): string | undefined {
  return card.weighted_score === null ? undefined : String(card.weighted_score);
}
