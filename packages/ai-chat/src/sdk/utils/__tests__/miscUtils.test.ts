/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { MockInstance } from 'vitest';
import {
  consoleError,
  consoleInfo,
  consoleWarn,
  errorOnce,
  getResponsiveElementPaddingValue,
  isDevelopmentBuild,
  warnOnce,
} from '../miscUtils';

// The top padding that keeps an embedded media player at its aspect ratio,
// relative to a 320px-wide frame.
describe('getResponsiveElementPaddingValue', () => {
  it('should return correct padding for default height', () => {
    expect(getResponsiveElementPaddingValue()).toBe('56.25%');
  });

  it('should return correct padding for custom height', () => {
    expect(getResponsiveElementPaddingValue(100)).toBe('31.25%');
  });
});

/** Runs `body` with no `process` global, as a page without a bundler has. */
function withoutProcess<T>(body: () => T): T {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'process');
  Reflect.deleteProperty(globalThis, 'process');
  try {
    return body();
  } finally {
    Object.defineProperty(globalThis, 'process', descriptor);
  }
}

describe('isDevelopmentBuild', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('is true for any NODE_ENV but production', () => {
    vi.stubEnv('NODE_ENV', 'development');
    expect(isDevelopmentBuild()).toBe(true);
    vi.stubEnv('NODE_ENV', 'test');
    expect(isDevelopmentBuild()).toBe(true);
    vi.stubEnv('NODE_ENV', 'production');
    expect(isDevelopmentBuild()).toBe(false);
  });

  it('is true with NODE_ENV unset', () => {
    vi.stubEnv('NODE_ENV', undefined);
    expect(isDevelopmentBuild()).toBe(true);
  });

  it('is false, and consoleWarn prints nothing, with no process global', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const result = withoutProcess(() => {
      consoleWarn('no process');
      return isDevelopmentBuild();
    });
    expect(result).toBe(false);
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('console helpers', () => {
  let error: MockInstance;
  let warn: MockInstance;
  let info: MockInstance;
  beforeEach(() => {
    error = vi.spyOn(console, 'error').mockImplementation(() => {});
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    info = vi.spyOn(console, 'info').mockImplementation(() => {});
    // The test setup mutes the console with mocks that keep their calls
    // between tests.
    [error, warn, info].forEach((spy) => spy.mockClear());
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('prefixes errors with [Chat] and development lines with [Chat dev]', () => {
    consoleError('broke', 1);
    consoleWarn('careful', 2);
    consoleInfo('ready', 3);
    expect(error).toHaveBeenCalledWith('[Chat] broke', 1);
    expect(warn).toHaveBeenCalledWith('[Chat dev] careful', 2);
    expect(info).toHaveBeenCalledWith('[Chat dev] ready', 3);
  });

  it('prints only errors in a production build', () => {
    vi.stubEnv('NODE_ENV', 'production');
    consoleError('broke');
    consoleWarn('careful');
    consoleInfo('ready');
    expect(error).toHaveBeenCalledTimes(1);
    expect(warn).not.toHaveBeenCalled();
    expect(info).not.toHaveBeenCalled();
  });

  it('prints each once helper once per owner and key', () => {
    const first = {};
    const second = {};
    warnOnce(first, 'a', 'warn a');
    warnOnce(first, 'a', 'warn a');
    warnOnce(first, 'b', 'warn b');
    warnOnce(second, 'a', 'warn a');
    errorOnce(first, 'a', 'error a');
    errorOnce(first, 'a', 'error a');
    errorOnce(second, 'a', 'error a');
    expect(warn.mock.calls.map(([text]) => text)).toEqual([
      '[Chat dev] warn a',
      '[Chat dev] warn b',
      '[Chat dev] warn a',
    ]);
    expect(error.mock.calls.map(([text]) => text)).toEqual([
      '[Chat] error a',
      '[Chat] error a',
    ]);
  });

  it('prints errorOnce in a production build, and records no warnOnce', () => {
    const owner = {};
    vi.stubEnv('NODE_ENV', 'production');
    warnOnce(owner, 'a', 'warn a');
    errorOnce(owner, 'a', 'error a');
    expect(warn).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledTimes(1);
    vi.unstubAllEnvs();
    warnOnce(owner, 'a', 'warn a');
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
