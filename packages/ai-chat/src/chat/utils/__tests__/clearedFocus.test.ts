/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { ServiceManager } from '../../../sdk/services/ServiceManager';
import { watchClearedFocus } from '../clearedFocus';

function setup() {
  const container = document.createElement('div');
  const button = document.createElement('button');
  container.append(button);
  document.body.append(container);
  button.focus();

  const state = { isRestarting: false, isHydrated: true };
  const hydrationService = { loadCount: 1 };
  let notify = () => {};
  const store = {
    getState: () => state,
    subscribe: (listener: () => void) => {
      notify = listener;
      return vi.fn();
    },
  };
  const requestFocus = vi.fn();
  const stop = watchClearedFocus(
    { store, hydrationService } as unknown as ServiceManager,
    () => container,
    requestFocus
  );
  const startRestart = () => {
    state.isRestarting = true;
    notify();
  };
  return { button, state, hydrationService, requestFocus, stop, startRestart };
}

describe('watchClearedFocus', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it('stops watching when the chat shuts down before a clear ends', () => {
    const { requestFocus, stop, startRestart } = setup();
    startRestart();
    vi.advanceTimersByTime(100);
    expect(vi.getTimerCount()).toBe(1);

    stop();
    vi.advanceTimersByTime(100);
    expect(vi.getTimerCount()).toBe(0);
    expect(requestFocus).not.toHaveBeenCalled();
  });

  it('stops watching when a restart loads the chat again', () => {
    const { button, hydrationService, requestFocus, startRestart } = setup();
    startRestart();
    hydrationService.loadCount += 1;
    button.remove();
    vi.advanceTimersByTime(100);
    expect(vi.getTimerCount()).toBe(0);
    expect(requestFocus).not.toHaveBeenCalled();
  });

  it('asks for focus once a slow clear that removed the element ends', () => {
    const { button, state, requestFocus, startRestart } = setup();
    startRestart();
    button.remove();
    vi.advanceTimersByTime(2000);
    expect(requestFocus).not.toHaveBeenCalled();

    state.isRestarting = false;
    vi.advanceTimersByTime(100);
    expect(requestFocus).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
