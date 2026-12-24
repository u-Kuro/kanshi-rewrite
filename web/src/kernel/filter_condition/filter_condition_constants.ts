// The vocabulary of filter conditions. The "any" choice is one constant because sets and switches both use it.
export const FILTER_CHOICE_ANY = 'any';
export const SET_MODE_ALL = 'all';
export const SET_MODES = [FILTER_CHOICE_ANY, SET_MODE_ALL] as const;
export const SET_ACTION_INCLUDE = 'include';
export const SET_ACTION_EXCLUDE = 'exclude';
export const SET_ACTIONS = [SET_ACTION_INCLUDE, SET_ACTION_EXCLUDE] as const;
export const SWITCH_STATE_YES = 'yes';
export const SWITCH_STATE_NO = 'no';
export const SWITCH_STATES = [FILTER_CHOICE_ANY, SWITCH_STATE_YES, SWITCH_STATE_NO] as const;
export const CONDITION_KIND_SET = 'set';
export const CONDITION_KIND_NUMBER = 'number_range';
export const CONDITION_KIND_SWITCH = 'switch';
export const CONDITION_KIND_TEXT = 'text';
export const NO_ITEMS = 0;
