const STRONG_DISLIKE_STRENGTH_NAME = 'strong';

/** How firmly a custom dislike removes a title (D139): a strong one feeds Non-Custom-Disliked, a mild one feeds Non-Custom-Semi-Disliked. */
export const CUSTOM_DISLIKE_STRENGTH = {
  strong: STRONG_DISLIKE_STRENGTH_NAME,
  mild: 'mild',
} as const;

export const CUSTOM_DISLIKE_STRENGTHS = [CUSTOM_DISLIKE_STRENGTH.strong, CUSTOM_DISLIKE_STRENGTH.mild] as const;

export type custom_dislike_strength = (typeof CUSTOM_DISLIKE_STRENGTHS)[number];
