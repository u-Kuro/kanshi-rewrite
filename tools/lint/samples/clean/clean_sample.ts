const SAMPLE_GREETING = 'hello';
const SAMPLE_CARD_LIMIT = 4;

export interface media_card {
  readonly card_title: string;
}

export function build_greeting(recipient_name: string): string {
  return `${SAMPLE_GREETING}, ${recipient_name}`;
}

export function build_card(card_title: string): media_card {
  return { card_title: card_title.slice(0, SAMPLE_CARD_LIMIT) };
}

export const sample_page_hooks = { transformIndexHtml: SAMPLE_GREETING };
