import { describe, expect, it, vi } from 'vitest';
import { YOUTUBE_API_NAMES, YOUTUBE_IFRAME_API_URL, YOUTUBE_PLAYER_VARIABLES } from '../core/youtube_constants';
import { start_youtube_player } from './youtube_player_loader';

const VIDEO_ID = 'abc123';
const ignore_embed_error = () => undefined;

function find_api_scripts() {
  return document.head.querySelectorAll(`script[src="${YOUTUBE_IFRAME_API_URL}"]`);
}

describe('youtube player loader', () => {
  it('asks for the script again after it failed to load', async () => {
    const first_start = start_youtube_player(document.createElement('div'), VIDEO_ID, ignore_embed_error);
    find_api_scripts()[0]?.dispatchEvent(new Event('error'));
    await expect(first_start).rejects.toThrow('did not load');
    expect(find_api_scripts()).toHaveLength(0);
  });

  it('adds the script once and builds each player inside its own mount element', async () => {
    const destroy_player = vi.fn();
    const built_players: unknown[] = [];
    class stand_in_player {
      readonly destroy = destroy_player;
      constructor(target_element: HTMLElement, options: unknown) {
        built_players.push([target_element.parentElement, options]);
      }
    }
    const mount_elements = [document.createElement('div'), document.createElement('div')];
    const starts = mount_elements.map((mount_element) => start_youtube_player(mount_element, VIDEO_ID, ignore_embed_error));
    expect(find_api_scripts()).toHaveLength(1);
    Reflect.set(window, YOUTUBE_API_NAMES.namespace, { Player: stand_in_player });
    (Reflect.get(window, YOUTUBE_API_NAMES.ready_callback) as () => void)();
    const [first_player] = await Promise.all(starts);
    const options = {
      [YOUTUBE_API_NAMES.video_id]: VIDEO_ID,
      [YOUTUBE_API_NAMES.player_variables]: YOUTUBE_PLAYER_VARIABLES,
      events: { [YOUTUBE_API_NAMES.on_error]: ignore_embed_error },
    };
    expect(built_players).toEqual(mount_elements.map((mount_element) => [mount_element, options]));
    first_player?.pause();
    first_player?.destroy();
    expect(destroy_player).toHaveBeenCalledTimes(1);
    expect(mount_elements[0]?.childElementCount).toBe(0);
  });
});
