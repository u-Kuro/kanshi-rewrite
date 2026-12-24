import { describe, expect, test, vi } from 'vitest';
import { create_update_lock_runner } from './update_lock';
import type { lock_manager } from './update_lock';

const WORK_RESULT = 'work done';

function lock_manager_of(lock: unknown): lock_manager {
  return { request: (_, _unused, on_lock) => on_lock(lock) };
}

describe('the update lock', () => {
  test('runs the work only when the lock is free', async () => {
    const work = vi.fn(() => Promise.resolve(WORK_RESULT));
    await expect(create_update_lock_runner(lock_manager_of(null))(work)).resolves.toBeUndefined();
    expect(work).not.toHaveBeenCalled();
    await expect(create_update_lock_runner(lock_manager_of({}))(work)).resolves.toBe(WORK_RESULT);
  });
});
