import { vi } from 'vitest';

/** What both visibility stand-ins replace and report, under the browser's own names. */
export const VISIBILITY_OBSERVER_NAME = 'IntersectionObserver';
export const INTERSECTING_MEMBER = 'isIntersecting';

/** jsdom cannot tell what is on screen: the test says which watched elements are. */
export function install_presence_observer_stand_in() {
  const watchers = new Map<Element, IntersectionObserverCallback>();
  vi.stubGlobal(
    VISIBILITY_OBSERVER_NAME,
    class {
      readonly report: IntersectionObserverCallback;
      constructor(report: IntersectionObserverCallback) {
        this.report = report;
      }
      observe(element: Element): void {
        watchers.set(element, this.report);
      }
      unobserve(element: Element): void {
        watchers.delete(element);
      }
      disconnect(): void {}
    },
  );
  return {
    change_visibility: (elements: readonly Element[], is_visible: boolean): void => {
      for (const element of elements) {
        watchers.get(element)?.([{ target: element, [INTERSECTING_MEMBER]: is_visible } as unknown as IntersectionObserverEntry], {} as IntersectionObserver);
      }
    },
  };
}
