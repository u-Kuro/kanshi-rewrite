import { MILLISECONDS_PER_SECOND } from '../time/time_constants';

export function seconds_to_milliseconds(seconds: number): number {
  return seconds * MILLISECONDS_PER_SECOND;
}
