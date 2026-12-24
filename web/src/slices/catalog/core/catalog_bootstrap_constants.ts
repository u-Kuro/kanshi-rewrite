import { CONNECTIVITY_OFFLINE } from '../../../kernel';
import type { label_key_table } from '../../../kernel';

export const BOOTSTRAP_RESULT_KINDS = {
  loaded_from_mirror: 'loaded_from_mirror',
  built_locally: 'built_locally',
  unavailable: 'unavailable',
  offline: CONNECTIVITY_OFFLINE,
} as const;

export const BOOTSTRAP_STATUS_LABELS = {
  mirror: 'downloading_catalog',
  local_build: 'building_catalog',
} as const satisfies label_key_table;

/** Names the last rung in the list of failed steps; mirrors are named by their URL. */
export const LOCAL_BUILD_STEP_SOURCE = 'local_build';
export const TRAILING_SLASHES_PATTERN = /\/+$/;
