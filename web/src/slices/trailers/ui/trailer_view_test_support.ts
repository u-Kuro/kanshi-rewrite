import { flush } from 'solid-js';
import { vi } from 'vitest';
import { INTERSECTING_MEMBER, VISIBILITY_OBSERVER_NAME } from '../../../kernel/view/view_presence_test_support';
import type { trailer_services } from '../browser/trailer_player';

type report_changes = (changes: readonly Readonly<Record<typeof INTERSECTING_MEMBER, boolean>>[]) => void;

/** Stands in for the browser's visibility observer. The result scrolls every watched trailer in or out of view. */
export function install_visibility_stand_in(): (is_visible: boolean) => Promise<void> {
  const reporters = new Set<report_changes>();
  class stand_in_visibility_observer {
    readonly observe: () => void;
    readonly disconnect: () => void;
    constructor(report: report_changes) {
      this.observe = () => reporters.add(report);
      this.disconnect = () => reporters.delete(report);
    }
  }
  vi.stubGlobal(VISIBILITY_OBSERVER_NAME, stand_in_visibility_observer);
  return async (is_visible) => {
    for (const report of reporters) {
      report([{ [INTERSECTING_MEMBER]: is_visible }]);
    }
    await new Promise((resolve) => setTimeout(resolve));
    flush();
  };
}

/** Trailer services with no remembered failure, whose player is an empty frame. */
export function create_stand_in_trailer_services(): trailer_services {
  return {
    failed_trailers: { is_waiting_for_retry: () => Promise.resolve(false), remember_failure: () => Promise.resolve() },
    start_player: (mount_element) => {
      mount_element.append(document.createElement('iframe'));
      return Promise.resolve({ pause: () => undefined, destroy: () => {
        mount_element.replaceChildren();
      } });
    },
  };
}
