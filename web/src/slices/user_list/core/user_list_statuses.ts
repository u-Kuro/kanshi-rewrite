/** The AniList MediaListStatus words a list entry can carry. */
export const USER_LIST_STATUSES = {
  current: 'CURRENT',
  planning: 'PLANNING',
  completed: 'COMPLETED',
  dropped: 'DROPPED',
  paused: 'PAUSED',
  repeating: 'REPEATING',
} as const;

export const USER_LIST_STATUS_VALUES = Object.values(USER_LIST_STATUSES);
