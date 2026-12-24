/** How the model rates a media: above the mean predicted score of the liked media, above the mean predicted score of all media, or neither. */
export const RECOMMENDATION_LEVELS = {
  not_recommended: 'not_recommended',
  above_all_media_mean: 'above_all_media_mean',
  above_liked_media_mean: 'above_liked_media_mean',
} as const;

export const RECOMMENDATION_LEVEL_VALUES = Object.values(RECOMMENDATION_LEVELS);
