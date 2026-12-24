import { createContext, onSettled, untrack, useContext } from 'solid-js';

export interface view_presence_listener {
  readonly item_entered_view: (item_id: number) => void;
  readonly item_left_view: (item_id: number) => void;
  /** Something on the page scrolled. */
  readonly view_scrolled: () => void;
}

export interface view_presence {
  /** Returns the end of the watch, which also reports the item as gone. */
  readonly watch_item: (item_element: Element, item_id: number) => () => void;
  readonly stop: () => void;
}

const SCROLL_EVENT = 'scroll';
/** A scroll inside any container counts, and watching it must not slow the scroll down. */
const SCROLL_LISTENER_OPTIONS = { capture: true, passive: true } as const;

const UNWATCHED_PRESENCE: view_presence = { watch_item: () => () => undefined, stop: () => undefined };

export function create_view_presence(listener: view_presence_listener): view_presence {
  // Without the observer nothing is ever reported as in view, which only costs the background work that follows from it.
  if (typeof IntersectionObserver !== 'function') {
    return UNWATCHED_PRESENCE;
  }
  const item_ids_by_element = new Map<Element, number>();
  const observer = new IntersectionObserver((changes) => {
    for (const change of changes) {
      const item_id = item_ids_by_element.get(change.target);
      if (item_id !== undefined) {
        const report = change.isIntersecting ? listener.item_entered_view : listener.item_left_view;
        report(item_id);
      }
    }
  });
  const report_scroll = (): void => {
    listener.view_scrolled();
  };
  document.addEventListener(SCROLL_EVENT, report_scroll, SCROLL_LISTENER_OPTIONS);
  return {
    watch_item: (item_element, item_id) => {
      item_ids_by_element.set(item_element, item_id);
      observer.observe(item_element);
      return () => {
        item_ids_by_element.delete(item_element);
        observer.unobserve(item_element);
        listener.item_left_view(item_id);
      };
    },
    stop: () => {
      observer.disconnect();
      document.removeEventListener(SCROLL_EVENT, report_scroll, SCROLL_LISTENER_OPTIONS);
    },
  };
}

export const VIEW_PRESENCE_CONTEXT = createContext<view_presence | null>(null);

/** The ref of an element that stands for one item: while mounted it is reported to the nearest view presence. */
export function create_presence_ref(read_item_id: () => number): (item_element: Element) => void {
  const presence = useContext(VIEW_PRESENCE_CONTEXT);
  let watched_element: Element | undefined;
  onSettled(() => (presence === null || watched_element === undefined ? undefined : presence.watch_item(watched_element, untrack(read_item_id))));
  return (item_element) => {
    watched_element = item_element;
  };
}
