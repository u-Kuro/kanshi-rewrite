import type { feature_media } from './feature_media';
import { mean_or_zero } from './mean_or_zero';
import {
  ANIME_KIND_FORMATS,
  MANGA_KIND_FORMATS,
  NOVEL_KIND_FORMAT,
  POPULARITY_KIND_ANIME,
  POPULARITY_KIND_MANGA,
  POPULARITY_KIND_NOVEL,
  POPULARITY_KINDS,
} from './media_score_modes_constants';

export type popularity_kind = (typeof POPULARITY_KINDS)[number];
export type popularity_modes = Record<popularity_kind, number>;
/** The three fields of a media that the modes read. */
export type score_modes_source = Pick<feature_media, 'format' | 'weighted_score' | 'popularity'>;

/** The means over the whole pool that the adjusted score compares a media against. A mean of nothing is 0. */
export interface media_score_modes {
  weighted_score_mode: number;
  popularity_mode_by_kind: popularity_modes;
  maximum_popularity_mode: number;
}

/** The kind whose popularity mode a format is compared with, or null for a format of none of the kinds (the old formatKind). */
export function format_popularity_kind(format: string | null): popularity_kind | null {
  if (format === null) {
    return null;
  }
  if (MANGA_KIND_FORMATS.has(format)) {
    return POPULARITY_KIND_MANGA;
  }
  if (format === NOVEL_KIND_FORMAT) {
    return POPULARITY_KIND_NOVEL;
  }
  return ANIME_KIND_FORMATS.has(format) ? POPULARITY_KIND_ANIME : null;
}

/** The number itself when it is finite and above zero, else null. */
export function positive_finite_or_null(candidate: number | null): number | null {
  return candidate !== null && Number.isFinite(candidate) && candidate > 0 ? candidate : null;
}

/** The popularity a media must reach to count as known: the mode of its kind, or the largest mode when its format has no kind (the old popularityThresholdForFormat). */
export function popularity_threshold_for_format(format: string | null, modes: Pick<media_score_modes, 'maximum_popularity_mode' | 'popularity_mode_by_kind'>): number {
  const kind = format_popularity_kind(format);
  return kind === null ? modes.maximum_popularity_mode : modes.popularity_mode_by_kind[kind];
}

/** The mean AniList weighted score and the mean popularity of each kind over a pool; titles without a score or popularity above zero are left out of that mean (the old collectMediaStats). */
export function collect_media_score_modes(pool: readonly score_modes_source[]): media_score_modes {
  const weighted_scores: number[] = [];
  const popularities: Record<popularity_kind, number[]> = { anime: [], manga: [], novel: [] };
  for (const media of pool) {
    const weighted_score = positive_finite_or_null(media.weighted_score);
    if (weighted_score !== null) {
      weighted_scores.push(weighted_score);
    }
    const popularity = positive_finite_or_null(media.popularity);
    const kind = format_popularity_kind(media.format);
    if (kind !== null && popularity !== null) {
      popularities[kind].push(popularity);
    }
  }
  const popularity_mode_by_kind: popularity_modes = {
    anime: mean_or_zero(popularities.anime),
    manga: mean_or_zero(popularities.manga),
    novel: mean_or_zero(popularities.novel),
  };
  return {
    weighted_score_mode: mean_or_zero(weighted_scores),
    popularity_mode_by_kind,
    maximum_popularity_mode: Math.max(popularity_mode_by_kind.anime, popularity_mode_by_kind.manga, popularity_mode_by_kind.novel),
  };
}
