/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { AppStore } from '../../../sdk/store/appStore';
import type { AppState } from '../../../types/state/AppState';
import { CarbonTheme } from '../../../types/config/CarbonTheme';
import { ThemeWatcherService } from '../ThemeWatcherService';

const background = vi.hoisted(() => ({ value: '' }));

vi.mock('../../utils/colors', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/colors')>()),
  getCSSVariableValue: () => background.value,
}));

/** A store in inherit mode: no theme configured, white derived. */
function inheritStore(): AppStore<AppState> {
  const state = {
    view: {
      derivedConfig: {
        themeWithDefaults: {
          originalCarbonTheme: null as CarbonTheme | null,
          derivedCarbonTheme: CarbonTheme.WHITE,
        },
      },
    },
  };
  return {
    getState: () => state,
    subscribe: () => () => {},
    dispatch: vi.fn(),
  } as unknown as AppStore<AppState>;
}

describe('ThemeWatcherService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('warns once about an unsupported --cds-background while it polls', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    warn.mockClear();
    error.mockClear();
    background.value = 'oklch(0.62 0.1 250)';
    const watcher = new ThemeWatcherService(inheritStore());
    watcher.startWatching();
    vi.advanceTimersByTime(5000);
    watcher.stopWatching();
    const lines = warn.mock.calls.map(([text]) => text);
    expect(lines).toEqual([
      '[Chat dev] Unsupported color format: "oklch(0.62 0.1 250)"',
    ]);
    expect(error).not.toHaveBeenCalled();
  });
});
