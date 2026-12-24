import { MEDIA_SEASON } from '../anilist_enums/anilist_enum_values';
import { MONTHS_PER_YEAR } from './time_constants';

/** The AniList seasons in calendar order; a season starts MONTHS_PER_SEASON months after the one before it. */
export const MEDIA_SEASONS_IN_YEAR_ORDER: readonly string[] = [MEDIA_SEASON.winter, MEDIA_SEASON.spring, MEDIA_SEASON.summer, MEDIA_SEASON.fall];
export const SEASONS_PER_YEAR = MEDIA_SEASONS_IN_YEAR_ORDER.length;
export const MONTHS_PER_SEASON = MONTHS_PER_YEAR / SEASONS_PER_YEAR;
