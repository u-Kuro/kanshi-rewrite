export interface MediaCard {
  readonly cardTitle: string;
}

export function buildCard(cardTitle: string): MediaCard {
  return { cardTitle };
}
