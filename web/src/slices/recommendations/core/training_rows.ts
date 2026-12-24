import {
  FULL_SAMPLE_RATE,
  MINIMUM_ROWS_PER_SIDE,
  SAME_STORY_RELATION_TYPES,
  UNKNOWN_POPULARITY_RANK,
  UNSCORED_SCORE,
} from './training_rows_constants';

/** One link from a title to another title; the adapter reads these off the catalog entry. */
export type relation_edge = {
  readonly relation_type: string;
  readonly related_media_id: number | null;
};

/** One list entry as the training selection sees it; a score that is not finite counts as not scored. */
export type training_entry = {
  readonly media_id: number | null;
  readonly score: number;
  readonly popularity: number | null;
  readonly relation_edges: readonly relation_edge[];
};

/** A scored entry that may train, with its position among the entries that have a media id. */
export type training_candidate = Omit<training_entry, 'media_id'> & {
  readonly row_index: number;
  readonly media_id: number;
};

/** The booster options that decide how few rows can still be trained on. */
export type training_row_options = {
  readonly min_child_weight: number;
  readonly subsample: number;
};

function finite_or(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

/** The fewest scored rows a model can be trained on (the old minTrainingRows): rows one side needs, on both sides, thinned by the row sample rate. */
export function minimum_training_rows(options: training_row_options): number {
  const rows_per_side = Math.ceil(Math.max(MINIMUM_ROWS_PER_SIDE, finite_or(options.min_child_weight, MINIMUM_ROWS_PER_SIDE)));
  const sample_rate = options.subsample > 0 && options.subsample <= FULL_SAMPLE_RATE ? options.subsample : FULL_SAMPLE_RATE;
  const rows_on_both_sides = rows_per_side + rows_per_side;
  return Math.ceil(rows_on_both_sides / sample_rate);
}

function popularity_rank(popularity: number | null): number {
  return popularity === null || Number.isNaN(popularity) || popularity === 0 ? UNKNOWN_POPULARITY_RANK : popularity;
}

function compare_candidates(first: training_candidate, second: training_candidate): number {
  if (first.score !== second.score) {
    return second.score - first.score;
  }
  const first_rank = popularity_rank(first.popularity);
  const second_rank = popularity_rank(second.popularity);
  if (first_rank !== second_rank) {
    return second_rank - first_rank;
  }
  return first.row_index - second.row_index;
}

function same_story_related_ids(edges: readonly relation_edge[]): number[] {
  const related_ids: number[] = [];
  for (const edge of edges) {
    const is_same_story = SAME_STORY_RELATION_TYPES.includes(edge.relation_type.trim().toUpperCase());
    if (is_same_story && edge.related_media_id !== null) {
      related_ids.push(edge.related_media_id);
    }
  }
  return related_ids;
}

/** The row indices that train, best score first (ties: more popular, then earlier); a title is skipped when a better one already stands for it or lists it as a same story relation (the old deduplicateRelatedScoredEntries). */
export function deduplicate_related_scored_entries(candidates: readonly training_candidate[]): number[] {
  const represented_ids = new Set<number>();
  const row_indices: number[] = [];
  for (const candidate of [...candidates].sort(compare_candidates)) {
    if (!represented_ids.has(candidate.media_id)) {
      row_indices.push(candidate.row_index);
      represented_ids.add(candidate.media_id);
      for (const related_id of same_story_related_ids(candidate.relation_edges)) {
        represented_ids.add(related_id);
      }
    }
  }
  return row_indices;
}

function collect_scored_candidates(entries: readonly training_entry[]): training_candidate[] {
  const candidates: training_candidate[] = [];
  let row_index = 0;
  for (const entry of entries) {
    if (entry.media_id !== null) {
      if (Number.isFinite(entry.score) && entry.score > UNSCORED_SCORE) {
        candidates.push({ ...entry, media_id: entry.media_id, row_index });
      }
      row_index += 1;
    }
  }
  return candidates;
}

/** The row indices to train on, or null when too few scored titles remain, before or after the same story filter (the old selectTrainingRows). The row index counts only entries that have a media id. */
export function select_training_rows(entries: readonly training_entry[], minimum_rows: number): number[] | null {
  const candidates = collect_scored_candidates(entries);
  if (candidates.length < minimum_rows) {
    return null;
  }
  const training_indices = deduplicate_related_scored_entries(candidates);
  return training_indices.length >= minimum_rows ? training_indices : null;
}
