import { SCRIPT_ELEMENT_NAME } from '../../../kernel/view/element_names';

export const DESCRIPTION_MARKUP_TYPE = 'text/html';
export const DESCRIPTION_LINK_ELEMENT_NAME = 'a';
const DESCRIPTION_STRONG_ELEMENT_NAME = 'strong';
/** The formatting seen in real AniList descriptions. Any other element keeps only its text. */
export const KEPT_DESCRIPTION_ELEMENT_NAMES: ReadonlySet<string> = new Set(['b', 'br', 'em', 'i', 'li', 'p', DESCRIPTION_STRONG_ELEMENT_NAME, 'u', 'ul']);
/** Elements whose text is code, not writing. */
export const DROPPED_DESCRIPTION_ELEMENT_NAMES: ReadonlySet<string> = new Set([SCRIPT_ELEMENT_NAME, 'style']);
export const DESCRIPTION_LINK_URL_PATTERN = /^https?:\/\/\S+$/;
