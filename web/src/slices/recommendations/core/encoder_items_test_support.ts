import type { band_affinity_source, content_value_source } from './encoder_items';

/** Values of one base with fixed affinities per item code: the strong band reads the first list, every other selection the second. */
export function band_affinities(strong_band: readonly number[], weak_band: readonly number[]): band_affinity_source {
  return {
    affinity_of_band: (selection) => Float64Array.from(selection === false ? weak_band : strong_band),
  };
}

/** Values of one base with fixed item values per item code and the number of titles scored high per item code; the bands are picked like band_affinities does. */
export function taste_values(strong_tastes: readonly number[], weak_tastes: readonly number[], liked_titles: readonly number[]): content_value_source {
  const bands = band_affinities(strong_tastes, weak_tastes);
  return {
    taste_of_band: (selection) => bands.affinity_of_band(selection),
    liked_titles_of_item: Float64Array.from(liked_titles),
  };
}
