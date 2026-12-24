import { describe, expect, it, vi } from 'vitest';
import { create_reauthentication_state } from './reauthentication_state';

const RAISES_AFTER_ONE_CLEAR = 2;

describe('re-authentication state', () => {
  it('raises once for repeated failures and again only after it was cleared', () => {
    const raise_reauthentication = vi.fn();
    const state = create_reauthentication_state(raise_reauthentication);
    state.require_reauthentication();
    state.require_reauthentication();
    expect([raise_reauthentication.mock.calls.length, state.is_reauthentication_required()]).toEqual([1, true]);
    state.clear_reauthentication();
    expect(state.is_reauthentication_required()).toBe(false);
    state.require_reauthentication();
    expect(raise_reauthentication).toHaveBeenCalledTimes(RAISES_AFTER_ONE_CLEAR);
  });
});
