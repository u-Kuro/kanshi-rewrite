/** The three kinds of affinity an item can have for the user, in display order. */
export const AFFINITY_KINDS = { favorite: 'favorite', other: 'other', disliked: 'disliked' } as const;

export const AFFINITY_KIND_VALUES = [AFFINITY_KINDS.favorite, AFFINITY_KINDS.other, AFFINITY_KINDS.disliked] as const;
