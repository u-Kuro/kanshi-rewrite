import { STUDIO_ROLE_ANY_CREDITED, STUDIO_ROLE_MAIN_ONLY } from '../../../kernel';

export const MEDIA_FILTER_PANEL_CLASS_NAMES = {
  panel: 'media_filter_panel',
  section_title: 'media_filter_section_title',
  actions: 'media_filter_actions',
} as const;

export const STUDIO_ROLE_CHOICES = [
  { value: STUDIO_ROLE_MAIN_ONLY, label: 'studio_role_main_only' },
  { value: STUDIO_ROLE_ANY_CREDITED, label: 'studio_role_any_credited' },
] as const;
