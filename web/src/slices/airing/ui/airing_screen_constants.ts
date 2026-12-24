import type { label_key } from '../../../kernel';
import { AIRING_VIEWS, type airing_view } from '../core/airing_view';

export const AIRING_VIEW_CHOICES: readonly airing_view[] = Object.values(AIRING_VIEWS);

export const AIRING_VIEW_LABEL_KEYS: Readonly<Record<airing_view, label_key>> = {
  [AIRING_VIEWS.released]: 'released_view',
  [AIRING_VIEWS.schedules]: 'schedules_view',
};

export const AIRING_SCREEN_CLASS_NAMES = {
  screen: 'airing_screen',
  rows: 'airing_rows',
  row: 'airing_row',
  title: 'airing_row_title',
} as const;
