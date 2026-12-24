import { MEDIA_RELEASE_STATUS, MEDIA_SEASONS_IN_YEAR_ORDER } from '../../../kernel';
import type { media_entry_record } from '../../catalog';
import {
  RELATIVE_SEASON_CURRENT,
  RELATIVE_SEASON_FUTURE,
  RELATIVE_SEASON_NEXT,
  RELATIVE_SEASON_ONGOING,
  RELATIVE_SEASON_PAST,
  RELATIVE_SEASON_PREVIOUS,
  RELATIVE_SEASONS,
  SEASON_OFFSET_NEXT,
  SEASON_OFFSET_PREVIOUS,
  SEASON_OFFSET_SAME,
} from './media_filter_constants';
import { count_seasons_since_year_zero, type media_filter_context } from './media_filter_context';

type relative_season = (typeof RELATIVE_SEASONS)[number];

const RELEASE_STATUSES_NOT_FINISHED: readonly string[] = [MEDIA_RELEASE_STATUS.releasing, MEDIA_RELEASE_STATUS.not_yet_released];

function read_season_index(entry: media_entry_record): number | null {
  if (entry.season === null || entry.season_year === null) {
    return null;
  }
  const season_position = MEDIA_SEASONS_IN_YEAR_ORDER.indexOf(entry.season);
  return season_position < SEASON_OFFSET_SAME ? null : count_seasons_since_year_zero(entry.season_year, season_position);
}

function does_relative_season_apply(candidate: relative_season, season_offset: number, is_release_open: boolean): boolean {
  switch (candidate) {
    case RELATIVE_SEASON_CURRENT:
      return season_offset === SEASON_OFFSET_SAME;
    case RELATIVE_SEASON_NEXT:
      return season_offset === SEASON_OFFSET_NEXT;
    case RELATIVE_SEASON_PREVIOUS:
      return season_offset === SEASON_OFFSET_PREVIOUS;
    case RELATIVE_SEASON_FUTURE:
      return season_offset > SEASON_OFFSET_SAME;
    case RELATIVE_SEASON_PAST:
      return season_offset < SEASON_OFFSET_SAME;
    case RELATIVE_SEASON_ONGOING:
      return season_offset === SEASON_OFFSET_SAME || (season_offset < SEASON_OFFSET_SAME && is_release_open);
  }
}

/**
 * The relative season choices that fit the entry, or null when its season or season year is missing or unknown (a null never matches an include).
 * Next also counts as future and previous also as past. Ongoing is the current season plus earlier seasons whose release is still going or not yet started (old app, item 12).
 */
export function list_relative_seasons(entry: media_entry_record, context: media_filter_context): readonly string[] | null {
  const season_index = read_season_index(entry);
  if (season_index === null) {
    return null;
  }
  const season_offset = season_index - context.reference_season_index;
  const is_release_open = entry.release_status !== null && RELEASE_STATUSES_NOT_FINISHED.includes(entry.release_status);
  return RELATIVE_SEASONS.filter((candidate) => does_relative_season_apply(candidate, season_offset, is_release_open));
}
