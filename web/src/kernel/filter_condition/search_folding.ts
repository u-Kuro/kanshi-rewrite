const NOT_A_LETTER_OR_DIGIT = /[^\p{L}\p{N}]/gu;

/**
 * The form a searched text and a searched-for text are compared in. Letter case, accents and full-width or half-width forms count as equal;
 * spaces and punctuation do not count. Letters and digits of every script stay.
 */
export function fold_search_text(text: string): string {
  return text.normalize('NFKD').replace(NOT_A_LETTER_OR_DIGIT, '').toLowerCase();
}
