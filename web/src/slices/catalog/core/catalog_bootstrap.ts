import { CONNECTIVITY_OFFLINE, resolve_label, start_stage_progress } from '../../../kernel';
import type { connectivity_result, label_key, stage_progress, stage_progress_options } from '../../../kernel';
import {
  BOOTSTRAP_RESULT_KINDS,
  BOOTSTRAP_STATUS_LABELS,
  LOCAL_BUILD_STEP_SOURCE,
  TRAILING_SLASHES_PATTERN,
} from './catalog_bootstrap_constants';

export interface catalog_mirror_sources {
  readonly compiled_mirrors: readonly string[];
  /** The mirrors of the last good version manifest, as saved in settings. */
  readonly learned_mirrors: readonly string[];
}

export interface catalog_bootstrap_options extends Omit<stage_progress_options, 'status_message'> {
  readonly mirror_sources: catalog_mirror_sources;
  readonly check_connection: () => Promise<connectivity_result>;
  /** Resolves once the catalog of this mirror is readable; a rejection must leave the readable catalog unchanged. */
  readonly load_from_mirror: (mirror_url: string, progress: stage_progress) => Promise<void>;
  /** Builds the catalog from AniList itself, so it needs no host of ours. */
  readonly build_locally: (progress: stage_progress) => Promise<void>;
}

export interface failed_bootstrap_step {
  readonly step_source: string;
  readonly failure_detail: string;
}

type successful_result_kind = typeof BOOTSTRAP_RESULT_KINDS.loaded_from_mirror | typeof BOOTSTRAP_RESULT_KINDS.built_locally;

interface ladder_history {
  /** The steps that failed before the ladder ended. */
  readonly failed_steps: readonly failed_bootstrap_step[];
}

export type catalog_bootstrap_result =
  | (ladder_history & { readonly result_kind: successful_result_kind; readonly step_source: string })
  | (ladder_history & { readonly result_kind: typeof BOOTSTRAP_RESULT_KINDS.unavailable })
  | { readonly result_kind: typeof BOOTSTRAP_RESULT_KINDS.offline };

interface bootstrap_step {
  readonly step_source: string;
  readonly success_kind: successful_result_kind;
  readonly status_label: label_key;
  readonly run: (progress: stage_progress) => Promise<void>;
}

/** Compiled mirrors, then learned mirrors, each address once. */
export function ladder_mirrors_of(mirror_sources: catalog_mirror_sources): readonly string[] {
  const candidate_urls = [...mirror_sources.compiled_mirrors, ...mirror_sources.learned_mirrors];
  const file_urls = candidate_urls.map((candidate_url) => candidate_url.trim().replace(TRAILING_SLASHES_PATTERN, ''));
  return [...new Set(file_urls)];
}

/** Each step gets its own tracker, so the estimate never carries over from a source that failed. */
async function try_step(options: catalog_bootstrap_options, step: bootstrap_step): Promise<failed_bootstrap_step | undefined> {
  const progress = start_stage_progress({ ...options, status_message: resolve_label(step.status_label) });
  try {
    await step.run(progress);
    return undefined;
  } catch (failure) {
    return { step_source: step.step_source, failure_detail: String(failure) };
  }
}

/** One step at a time on purpose: a later source is only tried when the earlier one failed. */
async function climb_steps(
  options: catalog_bootstrap_options,
  steps: readonly bootstrap_step[],
  failed_steps: readonly failed_bootstrap_step[],
): Promise<catalog_bootstrap_result> {
  const [next_step, ...remaining_steps] = steps;
  if (next_step === undefined) {
    return { result_kind: BOOTSTRAP_RESULT_KINDS.unavailable, failed_steps };
  }
  const failed_step = await try_step(options, next_step);
  if (failed_step === undefined) {
    return { result_kind: next_step.success_kind, step_source: next_step.step_source, failed_steps };
  }
  return climb_steps(options, remaining_steps, [...failed_steps, failed_step]);
}

/** The fallback ladder for the first catalog: every mirror in order, then a local build. Nothing is tried while offline. */
export async function bootstrap_catalog(options: catalog_bootstrap_options): Promise<catalog_bootstrap_result> {
  const connection = await options.check_connection();
  if (connection.result_kind === CONNECTIVITY_OFFLINE) {
    return { result_kind: BOOTSTRAP_RESULT_KINDS.offline };
  }
  const mirror_steps: readonly bootstrap_step[] = ladder_mirrors_of(options.mirror_sources).map((mirror_url) => ({
    step_source: mirror_url,
    success_kind: BOOTSTRAP_RESULT_KINDS.loaded_from_mirror,
    status_label: BOOTSTRAP_STATUS_LABELS.mirror,
    run: (progress) => options.load_from_mirror(mirror_url, progress),
  }));
  const local_build_step: bootstrap_step = {
    step_source: LOCAL_BUILD_STEP_SOURCE,
    success_kind: BOOTSTRAP_RESULT_KINDS.built_locally,
    status_label: BOOTSTRAP_STATUS_LABELS.local_build,
    run: options.build_locally,
  };
  return climb_steps(options, [...mirror_steps, local_build_step], []);
}
