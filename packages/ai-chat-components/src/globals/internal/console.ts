/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/**
 * Console helpers. Errors print in every build. Warnings print only in a
 * development build. Messages keep their own module prefixes.
 */

/**
 * Indicates if the host's bundler built the page for development: it set
 * `process.env.NODE_ENV` to any value but `production`. The published `es/`
 * keeps the expression for the host's bundler to replace. With no bundler
 * there's no `process`, so the read throws and the page counts as production.
 */
export function isDevelopmentBuild(): boolean {
  try {
    return process.env.NODE_ENV !== 'production';
  } catch {
    return false;
  }
}

/** Prints a warning, only in a development build. */
export function consoleWarn(...args: unknown[]): void {
  if (isDevelopmentBuild()) {
    console.warn(...args);
  }
}

/** The keys each owner has already printed. */
const printedKeys = new WeakMap<object, Set<string>>();

/** Records that `owner` printed `key`. Returns `false` if it already had. */
function markPrinted(owner: object, key: string): boolean {
  let keys = printedKeys.get(owner);
  if (!keys) {
    keys = new Set();
    printedKeys.set(owner, keys);
  }
  if (keys.has(key)) {
    return false;
  }
  keys.add(key);
  return true;
}

/**
 * Prints a warning once per `owner` per `key`, only in a development build.
 * A production build records nothing.
 */
export function warnOnce(owner: object, key: string, ...args: unknown[]): void {
  if (isDevelopmentBuild() && markPrinted(owner, `warn:${key}`)) {
    console.warn(...args);
  }
}

/**
 * Prints an error once per `owner` per `key`, for an error that would repeat
 * on every render or streaming update.
 */
export function errorOnce(
  owner: object,
  key: string,
  ...args: unknown[]
): void {
  if (markPrinted(owner, `error:${key}`)) {
    console.error(...args);
  }
}
