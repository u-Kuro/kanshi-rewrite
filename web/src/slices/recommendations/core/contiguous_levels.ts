import { CONTIGUOUS_BROKEN_CLUSTER_MESSAGE } from './contiguous_levels_constants';
import { number_at } from './number_access';

/** The anchor run of every level in left to right order: the level it carries and the half-open range of positions it covers. */
interface anchor_geometry {
  readonly levels: Int32Array;
  readonly starts: Int32Array;
  readonly ends: Int32Array;
}

/** The log counts per position and the mean log count of every level (its centre), which decide where a gap between two anchors is cut. */
interface log_profile {
  readonly log_counts: Float64Array;
  readonly level_centres: Float64Array;
}

/** Positions where each run of equal levels starts, then the end of the last run, so run r covers boundaries[r] up to boundaries[r + 1]. */
function run_boundaries_of(level_per_position: Int32Array): number[] {
  const boundaries = [0];
  for (let position = 1; position < level_per_position.length; position += 1) {
    if (number_at(level_per_position, position) !== number_at(level_per_position, position - 1)) {
      boundaries.push(position);
    }
  }
  boundaries.push(level_per_position.length);
  return boundaries;
}

function level_total_of(level_per_position: Int32Array): number {
  let level_total = 0;
  for (const level of level_per_position) {
    if (level >= level_total) {
      level_total = level + 1;
    }
  }
  return level_total;
}

function beats_anchor(candidate_length: number, candidate_items: number, best_length: number, best_items: number): boolean {
  return candidate_length > best_length || (candidate_length === best_length && candidate_items > best_items);
}

/** The run numbers of every level's anchor, left to right. The anchor is the run with the most distinct values, then the most items, then the leftmost. */
function anchor_runs_of(counts: ArrayLike<number>, level_per_position: Int32Array, boundaries: readonly number[], level_total: number): Int32Array {
  const anchor_runs = new Int32Array(level_total).fill(-1);
  const best_lengths = new Int32Array(level_total);
  const best_item_totals = new Float64Array(level_total);
  for (let run = 0; run < boundaries.length - 1; run += 1) {
    const run_start = number_at(boundaries, run);
    const run_end = number_at(boundaries, run + 1);
    const run_level = number_at(level_per_position, run_start);
    const run_length = run_end - run_start;
    let run_items = 0;
    for (let position = run_start; position < run_end; position += 1) {
      run_items += number_at(counts, position);
    }
    const has_no_anchor = number_at(anchor_runs, run_level) < 0;
    if (has_no_anchor || beats_anchor(run_length, run_items, number_at(best_lengths, run_level), number_at(best_item_totals, run_level))) {
      anchor_runs[run_level] = run;
      best_lengths[run_level] = run_length;
      best_item_totals[run_level] = run_items;
    }
  }
  return anchor_runs.sort();
}

function anchor_geometry_of(anchor_runs: Int32Array, boundaries: readonly number[], level_per_position: Int32Array): anchor_geometry {
  const geometry: anchor_geometry = {
    levels: new Int32Array(anchor_runs.length),
    starts: new Int32Array(anchor_runs.length),
    ends: new Int32Array(anchor_runs.length),
  };
  for (let anchor_index = 0; anchor_index < anchor_runs.length; anchor_index += 1) {
    const anchor_run = number_at(anchor_runs, anchor_index);
    const anchor_start = number_at(boundaries, anchor_run);
    geometry.levels[anchor_index] = number_at(level_per_position, anchor_start);
    geometry.starts[anchor_index] = anchor_start;
    geometry.ends[anchor_index] = number_at(boundaries, anchor_run + 1);
  }
  return geometry;
}

function squared_distance(value: number, centre: number): number {
  const distance = value - centre;
  return distance * distance;
}

function log_profile_of(counts: ArrayLike<number>, level_per_position: Int32Array, level_total: number): log_profile {
  const log_counts = Float64Array.from(counts, (count) => Math.log(count));
  const level_centres = new Float64Array(level_total);
  const level_sizes = new Int32Array(level_total);
  for (let position = 0; position < level_per_position.length; position += 1) {
    const level = number_at(level_per_position, position);
    level_centres[level] = number_at(level_centres, level) + number_at(log_counts, position);
    level_sizes[level] = number_at(level_sizes, level) + 1;
  }
  for (let level = 0; level < level_total; level += 1) {
    level_centres[level] = number_at(level_centres, level) / number_at(level_sizes, level);
  }
  return { log_counts, level_centres };
}

/** The one cut position for all breakers between two anchors: the first position (scanning from the gap start to the gap end) with the lowest squared distance to the two centres. */
function best_cut_between(profile: log_profile, left_level: number, right_level: number, gap_start: number, gap_end: number): number {
  const left_centre = number_at(profile.level_centres, left_level);
  const right_centre = number_at(profile.level_centres, right_level);
  let all_right_cost = 0;
  for (let position = gap_start; position < gap_end; position += 1) {
    all_right_cost += squared_distance(number_at(profile.log_counts, position), right_centre);
  }
  let left_cost = 0;
  let right_cost = 0;
  let best_cost = Infinity;
  let best_cut = gap_start;
  for (let cut = gap_start; cut <= gap_end; cut += 1) {
    const cut_cost = left_cost + (all_right_cost - right_cost);
    if (cut_cost < best_cost) {
      best_cost = cut_cost;
      best_cut = cut;
    }
    if (cut < gap_end) {
      left_cost += squared_distance(number_at(profile.log_counts, cut), left_centre);
      right_cost += squared_distance(number_at(profile.log_counts, cut), right_centre);
    }
  }
  return best_cut;
}

function fill_gap_after(result: Int32Array, anchors: anchor_geometry, anchor_index: number, profile: log_profile): void {
  const gap_start = number_at(anchors.ends, anchor_index);
  const gap_end = number_at(anchors.starts, anchor_index + 1);
  if (gap_end <= gap_start) {
    return;
  }
  const left_level = number_at(anchors.levels, anchor_index);
  const right_level = number_at(anchors.levels, anchor_index + 1);
  const cut = best_cut_between(profile, left_level, right_level, gap_start, gap_end);
  result.fill(left_level, gap_start, cut);
  result.fill(right_level, cut, gap_end);
}

function fill_around_anchors(position_total: number, anchors: anchor_geometry, profile: log_profile): Int32Array {
  const result = new Int32Array(position_total);
  const last_anchor_index = anchors.levels.length - 1;
  result.fill(number_at(anchors.levels, 0), 0, number_at(anchors.starts, 0));
  result.fill(number_at(anchors.levels, last_anchor_index), number_at(anchors.ends, last_anchor_index));
  for (let anchor_index = 0; anchor_index <= last_anchor_index; anchor_index += 1) {
    result.fill(number_at(anchors.levels, anchor_index), number_at(anchors.starts, anchor_index), number_at(anchors.ends, anchor_index));
    if (anchor_index < last_anchor_index) {
      fill_gap_after(result, anchors, anchor_index, profile);
    }
  }
  return result;
}

/**
 * Makes every level one run along the positions (old contiguous). Levels must be dense: every number from 0 to the highest level appears.
 * Each level keeps its anchor run, and the breakers between two neighbouring anchors are split at one cut by their log counts.
 * Levels that already are one run each come back as the very same array.
 */
export function make_levels_contiguous(counts: ArrayLike<number>, levels: Int32Array): Int32Array {
  if (levels.length === 0) {
    return levels;
  }
  const boundaries = run_boundaries_of(levels);
  const level_total = level_total_of(levels);
  if (boundaries.length - 1 === level_total) {
    return levels;
  }
  const anchors = anchor_geometry_of(anchor_runs_of(counts, levels, boundaries, level_total), boundaries, levels);
  const result = fill_around_anchors(levels.length, anchors, log_profile_of(counts, levels, level_total));
  if (run_boundaries_of(result).length - 1 !== level_total) {
    throw new Error(CONTIGUOUS_BROKEN_CLUSTER_MESSAGE);
  }
  return result;
}
