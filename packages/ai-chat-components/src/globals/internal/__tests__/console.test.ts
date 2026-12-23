/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  consoleWarn,
  errorOnce,
  isDevelopmentBuild,
  warnOnce,
} from '../console.js';

/** Runs `body` with no `process` global, as a page without a bundler has. */
function withoutProcess<T>(body: () => T): T {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'process');
  Reflect.deleteProperty(globalThis, 'process');
  try {
    return body();
  } finally {
    if (descriptor) {
      Object.defineProperty(globalThis, 'process', descriptor);
    }
  }
}

describe('console helpers', () => {
  let warn: ReturnType<typeof vi.spyOn>;
  let error: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    error = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('counts any NODE_ENV but production, and an unset one, as development', () => {
    vi.stubEnv('NODE_ENV', 'development');
    expect(isDevelopmentBuild()).toBe(true);
    vi.stubEnv('NODE_ENV', 'test');
    expect(isDevelopmentBuild()).toBe(true);
    vi.stubEnv('NODE_ENV', undefined);
    expect(isDevelopmentBuild()).toBe(true);
    vi.stubEnv('NODE_ENV', 'production');
    expect(isDevelopmentBuild()).toBe(false);
  });

  it('counts a page with no process global as production', () => {
    const result = withoutProcess(() => {
      consoleWarn('no process');
      return isDevelopmentBuild();
    });
    expect(result).toBe(false);
    expect(warn).not.toHaveBeenCalled();
  });

  it('prints warnings only in a development build', () => {
    consoleWarn('dev');
    vi.stubEnv('NODE_ENV', 'production');
    consoleWarn('prod');
    expect(warn.mock.calls).toEqual([['dev']]);
  });

  it('prints each once helper once per owner and key', () => {
    const first = {};
    const second = {};
    warnOnce(first, 'a', 'warn a');
    warnOnce(first, 'a', 'warn a');
    warnOnce(second, 'a', 'warn a');
    errorOnce(first, 'a', 'error a');
    errorOnce(first, 'a', 'error a');
    errorOnce(first, 'b', 'error b');
    expect(warn.mock.calls).toEqual([['warn a'], ['warn a']]);
    expect(error.mock.calls).toEqual([['error a'], ['error b']]);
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
