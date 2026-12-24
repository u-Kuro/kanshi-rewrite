import { AUTOMATIC_UPDATE_MINIMUM_AGE_MILLISECONDS } from './update_run_constants';

export interface automatic_update_facts {
  /** The auto_update setting. */
  readonly auto_update: boolean;
  /** When the last run completed; undefined before the first one. */
  readonly last_completed_milliseconds: number | undefined;
  readonly current_milliseconds: number;
}

/** A completion time later than now means the clock was set back since, so the age is unknown and a run is due. */
export function is_automatic_update_due(facts: automatic_update_facts): boolean {
  const { auto_update, last_completed_milliseconds, current_milliseconds } = facts;
  if (!auto_update) {
    return false;
  }
  return (
    last_completed_milliseconds === undefined ||
    last_completed_milliseconds > current_milliseconds ||
    current_milliseconds - last_completed_milliseconds >= AUTOMATIC_UPDATE_MINIMUM_AGE_MILLISECONDS
  );
}
