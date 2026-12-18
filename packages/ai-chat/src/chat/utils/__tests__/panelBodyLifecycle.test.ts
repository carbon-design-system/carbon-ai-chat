/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { HydrationBodyLifecycle } from '../panelBodyLifecycle.js';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('hydration body lifetime', () => {
  it('restarts the delay for a load that starts long after connect', () => {
    const announce = vi.fn();
    const owner = new HydrationBodyLifecycle(
      { isHydrated: true, announcement: 'Loading' },
      announce
    );
    owner.connect();
    vi.advanceTimersByTime(1000);
    owner.update({ isHydrated: false, announcement: 'Loading' });
    expect(owner.getSnapshot()).toBe(false);
    vi.advanceTimersByTime(100);
    owner.update({ isHydrated: true, announcement: 'Loading' });
    vi.runOnlyPendingTimers();
    vi.runOnlyPendingTimers();
    expect(announce).not.toHaveBeenCalled();
    owner.disconnect();
  });

  it('cancels both content and already queued speech when retired', () => {
    const announce = vi.fn();
    const owner = new HydrationBodyLifecycle(
      { isHydrated: false, announcement: 'Loading' },
      announce
    );
    owner.connect();
    vi.advanceTimersByTime(399);
    owner.disconnect();
    owner.disconnect();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(1000);
    expect(owner.getSnapshot()).toBe(false);
    owner.connect();
    vi.advanceTimersByTime(400);
    expect(owner.getSnapshot()).toBe(true);
    owner.disconnect();
    expect(vi.getTimerCount()).toBe(0);
    vi.runOnlyPendingTimers();
    expect(announce).not.toHaveBeenCalled();
  });

  it('hides content and tells listeners on a reconnect after the delay, then shows and announces again', () => {
    const announce = vi.fn();
    const listener = vi.fn();
    const owner = new HydrationBodyLifecycle(
      { isHydrated: false, announcement: 'Loading' },
      announce
    );
    owner.subscribe(listener);
    owner.connect();
    vi.advanceTimersByTime(401);
    expect(owner.getSnapshot()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledTimes(1);

    owner.disconnect();
    owner.connect();
    expect(owner.getSnapshot()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(399);
    expect(owner.getSnapshot()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(owner.getSnapshot()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(3);
    vi.advanceTimersByTime(1);
    expect(announce.mock.calls).toEqual([['Loading'], ['Loading']]);
    owner.disconnect();
  });
});
