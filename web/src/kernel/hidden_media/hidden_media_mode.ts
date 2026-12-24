/** The three readings of one category's hidden list (D39), shared by the category record that stores the chosen one and the media list that applies it. */
export const HIDDEN_MEDIA_MODE_HIDE_HIDDEN = 'hide_hidden';
export const HIDDEN_MEDIA_MODE_SHOW_ONLY_HIDDEN = 'show_only_hidden';
export const HIDDEN_MEDIA_MODE_SHOW_ALL = 'show_all';
export const HIDDEN_MEDIA_MODES = [HIDDEN_MEDIA_MODE_HIDE_HIDDEN, HIDDEN_MEDIA_MODE_SHOW_ONLY_HIDDEN, HIDDEN_MEDIA_MODE_SHOW_ALL] as const;

export type hidden_media_mode = (typeof HIDDEN_MEDIA_MODES)[number];

/** A new category hides its hidden entries until the user picks another mode. */
export const DEFAULT_HIDDEN_MEDIA_MODE: hidden_media_mode = HIDDEN_MEDIA_MODE_HIDE_HIDDEN;
