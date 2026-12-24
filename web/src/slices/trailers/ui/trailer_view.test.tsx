import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolve_label } from '../../../kernel';
import { mount_view } from '../../../kernel/view/mounted_view_test_support';
import type { start_trailer_player } from '../browser/trailer_player';
import { TrailerView } from './trailer_view';
import { install_visibility_stand_in } from './trailer_view_test_support';
import { TRAILER_VIEW_CLASS_NAMES } from './trailer_view_constants';

const TRAILER_ID = 'video id';
const SEARCH_URL = 'https://example.test/search';
const COVER_URL = 'https://example.test/cover.png';

let scroll_trailer: (is_visible: boolean) => Promise<void>;

function mount_trailer_view(conditions: { is_waiting?: boolean; is_offline?: boolean } = {}) {
  const remembered_ids: string[] = [];
  const pause = vi.fn();
  const destroy = vi.fn();
  let report_embed_error: () => void = () => undefined;
  const start_player = vi.fn<start_trailer_player>((mount_element, _unused, on_embed_error) => {
    if (conditions.is_offline === true) {
      return Promise.reject(new Error('offline'));
    }
    report_embed_error = on_embed_error;
    mount_element.append(document.createElement('iframe'));
    return Promise.resolve({
      pause,
      destroy: () => {
        destroy();
        mount_element.replaceChildren();
      },
    });
  });
  const view = mount_view(() => (
    <TrailerView
      trailer_id={TRAILER_ID}
      cover_image_url={COVER_URL}
      search_url={SEARCH_URL}
      start_player={start_player}
      failed_trailers={{
        is_waiting_for_retry: () => Promise.resolve(conditions.is_waiting === true),
        remember_failure: (trailer_id) => {
          remembered_ids.push(trailer_id);
          return Promise.resolve();
        },
      }}
    />
  ));
  flush();
  const find_element = (selector: string) => view.container_element.querySelector(selector);
  return {
    ...view,
    start_player,
    pause,
    destroy,
    remembered_ids,
    fail_embed: async () => {
      report_embed_error();
      await scroll_trailer(true);
    },
    has_player: () => find_element('iframe') !== null,
    cover_url: () => find_element(`.${TRAILER_VIEW_CLASS_NAMES.cover}`)?.getAttribute('src'),
    watch_link: () => find_element(`.${TRAILER_VIEW_CLASS_NAMES.watch}`),
    search_link: () => find_element(`.${TRAILER_VIEW_CLASS_NAMES.search}`),
  };
}

describe('trailer view', () => {
  beforeEach(() => {
    scroll_trailer = install_visibility_stand_in();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('starts the player only once it is in view and keeps it, paused, out of view', async () => {
    const view = mount_trailer_view();
    expect(view.start_player).not.toHaveBeenCalled();
    expect(view.cover_url()).toBe(COVER_URL);
    await scroll_trailer(true);
    expect(view.has_player()).toBe(true);
    expect(view.cover_url()).toBeUndefined();
    expect(view.watch_link()).toBeNull();
    expect(view.search_link()?.getAttribute('href')).toBe(SEARCH_URL);
    await scroll_trailer(false);
    await scroll_trailer(true);
    expect(view.pause).toHaveBeenCalledTimes(1);
    expect(view.start_player).toHaveBeenCalledTimes(1);
    view.dispose();
    expect(view.destroy).toHaveBeenCalledTimes(1);
  });

  it('shows the cover, the external open and the search after an embed error, and remembers it', async () => {
    const view = mount_trailer_view();
    await scroll_trailer(true);
    await view.fail_embed();
    expect(view.has_player()).toBe(false);
    expect(view.cover_url()).toBe(COVER_URL);
    expect(view.watch_link()?.textContent).toBe(resolve_label('watch_on_youtube'));
    expect(view.watch_link()?.getAttribute('href')).toBe('https://www.youtube.com/watch?v=video%20id');
    expect(view.search_link()?.textContent).toBe(resolve_label('search_on_youtube'));
    expect(view.remembered_ids).toEqual([TRAILER_ID]);
    view.dispose();
  });

  it('does not try a video that still waits for its retry', async () => {
    const view = mount_trailer_view({ is_waiting: true });
    await scroll_trailer(true);
    expect(view.start_player).not.toHaveBeenCalled();
    expect(view.watch_link()).not.toBeNull();
    view.dispose();
  });

  it('retries a player script that did not load, without remembering the video', async () => {
    const view = mount_trailer_view({ is_offline: true });
    await scroll_trailer(true);
    await scroll_trailer(true);
    expect(view.start_player).toHaveBeenCalledTimes(2);
    expect(view.remembered_ids).toEqual([]);
    expect(view.cover_url()).toBeDefined();
    view.dispose();
  });
});
