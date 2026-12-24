import { MILLISECONDS_PER_SECOND } from '../../../kernel';
import type { recommendation_entry_record } from '../../recommendations';
import { UNSCORED_USER_SCORE } from './media_filter_constants';
import type { media_filter_subject } from './media_filter_subject';
import type { media_sort_values } from './media_sort_values';
import { start_time_of } from './media_start_time';

/** The two numbers of a model result that a sort reads. */
export type media_sort_scores = Pick<recommendation_entry_record, 'predicted_score' | 'adjusted_score'>;

/** AniList writes 0 for a list entry the user has not scored. */
function user_score_of(user_entry: media_filter_subject['user_entry']): number | null {
  if (user_entry === null || user_entry.score === UNSCORED_USER_SCORE) {
    return null;
  }
  return user_entry.score;
}

/** The numbers one subject is sorted by (D148). Both model numbers are unknown for a media without a result. Nothing records when a media was added to a list. */
export function read_media_sort_values({ entry, user_entry }: media_filter_subject, scores: media_sort_scores | null): media_sort_values {
  return {
    media_id: entry.media_id,
    adjusted_score: scores?.adjusted_score ?? null,
    score: scores?.predicted_score ?? null,
    weighted_score: entry.weighted_score,
    user_score: user_score_of(user_entry),
    popularity: entry.popularity,
    trending: entry.trending,
    favourites: entry.favourites,
    start_time: start_time_of(entry),
    updated_time: entry.updated_at === 0 ? null : entry.updated_at * MILLISECONDS_PER_SECOND,
    added_time: null,
  };
}
