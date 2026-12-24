import type { label_key } from '../../../kernel';
import { COLOR_SCHEME_VALUES } from '../../settings';
import type { color_scheme } from '../../settings';

export const SETTINGS_SCREEN_CLASS_NAMES = { screen: 'settings_screen' } as const;

export const COLOR_SCHEME_CHOICES: readonly color_scheme[] = Object.values(COLOR_SCHEME_VALUES);

export const COLOR_SCHEME_LABEL_KEYS: Readonly<Record<color_scheme, label_key>> = {
  [COLOR_SCHEME_VALUES.system]: 'color_scheme_system',
  [COLOR_SCHEME_VALUES.light]: 'color_scheme_light',
  [COLOR_SCHEME_VALUES.dark]: 'color_scheme_dark',
};
