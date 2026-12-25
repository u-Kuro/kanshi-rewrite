import { MEDIA_FORMAT, MEDIA_RELATION_TYPE, MEDIA_RELEASE_STATUS } from '../../../kernel';
/** The set filter whose values are other set filters: their include values form one union. */
export const MATCH_ANY_FILTER_FIELD = 'match_any_filter';
import { USER_LIST_STATUSES } from '../../user_list';

// The relative season choices of the old app (work/notes/workers_media_filters.md items 8 and 12): the values of the relative_seasons facet.
export const RELATIVE_SEASON_CURRENT = 'current_season';
export const RELATIVE_SEASON_NEXT = 'next_season';
export const RELATIVE_SEASON_PREVIOUS = 'previous_season';
export const RELATIVE_SEASON_ONGOING = 'ongoing_seasons';
export const RELATIVE_SEASON_FUTURE = 'future_seasons';
export const RELATIVE_SEASON_PAST = 'past_seasons';
export const RELATIVE_SEASONS = [
  RELATIVE_SEASON_CURRENT,
  RELATIVE_SEASON_NEXT,
  RELATIVE_SEASON_PREVIOUS,
  RELATIVE_SEASON_ONGOING,
  RELATIVE_SEASON_FUTURE,
  RELATIVE_SEASON_PAST,
] as const;
// How far a season lies from the reference season, counted in seasons.
export const SEASON_OFFSET_SAME = 0;
export const SEASON_OFFSET_NEXT = 1;
export const SEASON_OFFSET_PREVIOUS = -1;
// The calendar quarters (SEASONS_PER_YEAR and MONTHS_PER_SEASON in the kernel) give the reference season, as the old app did: January to March winter, April to June spring, July to September summer, October to December fall.
export const FIRST_CALENDAR_MONTH = 1;
export const MINIMUM_CLOCK_YEAR = 1;

/** The hidden filter of one category (D39): leave its hidden entries out, show only them, or show everything. */
export { HIDDEN_MEDIA_MODE_HIDE_HIDDEN, HIDDEN_MEDIA_MODE_SHOW_ALL, HIDDEN_MEDIA_MODE_SHOW_ONLY_HIDDEN, HIDDEN_MEDIA_MODES } from '../../../kernel';

// The Status and Score filters read the user's own list. A media that is not on the list reads as this status word (it is not an AniList status), so "not on my list" is a choice like any list status.
export const USER_STATUS_NOT_ON_LIST = 'NOT_ON_LIST';
// AniList stores 0 for an entry that is on the list without a score, so the Score filter reads this value as unknown.
export const UNSCORED_USER_SCORE = 0;

// The Shown List values that custom dislikes feed (D139): a title carries the first when no strong dislike matches it and the second when no mild one does.
export const SHOWN_LIST_NON_CUSTOM_DISLIKED = 'Non-Custom-Disliked';
export const SHOWN_LIST_NON_CUSTOM_SEMI_DISLIKED = 'Non-Custom-Semi-Disliked';

// The relation switches (D169).
export const PREQUEL_RELATION_TYPES: readonly string[] = [MEDIA_RELATION_TYPE.prequel];
export const ADAPTATION_RELATION_TYPES: readonly string[] = [MEDIA_RELATION_TYPE.adaptation, MEDIA_RELATION_TYPE.alternative];
export const ANIME_ADAPTATION_FORMATS: readonly string[] = [
  MEDIA_FORMAT.television,
  MEDIA_FORMAT.tv_short,
  MEDIA_FORMAT.movie,
  MEDIA_FORMAT.special,
  MEDIA_FORMAT.ova,
  MEDIA_FORMAT.ona,
];
export const ADAPTATION_RELEASE_STATUSES: readonly string[] = [MEDIA_RELEASE_STATUS.finished, MEDIA_RELEASE_STATUS.releasing, MEDIA_RELEASE_STATUS.not_yet_released];
/** A title on the list with one of these statuses still counts as unseen. */
export const UNSEEN_USER_STATUSES: readonly string[] = [USER_LIST_STATUSES.dropped, USER_LIST_STATUSES.planning];
export const SEEN_THROUGH_USER_STATUSES: readonly string[] = [USER_LIST_STATUSES.completed, USER_LIST_STATUSES.repeating];
/** A sequel the user already finished, repeats or dropped is not the next one to start. */
export const CLOSED_USER_STATUSES: readonly string[] = [...SEEN_THROUGH_USER_STATUSES, USER_LIST_STATUSES.dropped];
