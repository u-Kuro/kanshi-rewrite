import { MEDIA_RELATION_TYPE } from '../../../kernel';

/** A list score at or below this counts as not scored (the old UNSCORED). */
export const UNSCORED_SCORE = 0;
export const RELATION_TYPE_SEQUEL = MEDIA_RELATION_TYPE.sequel;
export const RELATION_TYPE_SIDE_STORY = MEDIA_RELATION_TYPE.side_story;

/** Relation types (AniList names, compared after trim and upper case) that make two titles one story, so only one of them trains (the old mediaRelationTypes). */
export const SAME_STORY_RELATION_TYPES: readonly string[] = [
  MEDIA_RELATION_TYPE.source,
  MEDIA_RELATION_TYPE.adaptation,
  MEDIA_RELATION_TYPE.prequel,
  RELATION_TYPE_SEQUEL,
  MEDIA_RELATION_TYPE.parent,
  RELATION_TYPE_SIDE_STORY,
  MEDIA_RELATION_TYPE.summary,
  MEDIA_RELATION_TYPE.compilation,
  MEDIA_RELATION_TYPE.contains,
  MEDIA_RELATION_TYPE.alternative,
  MEDIA_RELATION_TYPE.spin_off,
];
/** A title with unknown popularity (0 or not a number) sorts after every known one. */
export const UNKNOWN_POPULARITY_RANK = Number.NEGATIVE_INFINITY;
/** A side needs at least one row, whatever a tiny child weight says. */
export const MINIMUM_ROWS_PER_SIDE = 1;
/** The row sample rate that keeps every row. */
export const FULL_SAMPLE_RATE = 1;
