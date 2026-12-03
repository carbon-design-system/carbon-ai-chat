/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import cloneDeep from 'lodash-es/cloneDeep.js';

/**
 * Recursively deep freezes an object.
 */
function deepFreeze(object: any) {
  Object.freeze(object);

  Object.getOwnPropertyNames(object).forEach((prop) => {
    if (
      Object.prototype.hasOwnProperty.call(object, prop) &&
      object[prop] !== null &&
      (typeof object[prop] === 'object' ||
        typeof object[prop] === 'function') &&
      !Object.isFrozen(object[prop])
    ) {
      deepFreeze(object[prop]);
    }
  });

  return object;
}

/**
 * Deep freezes a copy made by `cloneDeep` from `original`, but leaves alone every value the copy
 * shares with the original. `cloneDeep` keeps functions, classes and other values it can't copy by
 * reference, and those belong to the host, so they stay as the host made them.
 * Non-empty typed-array copies remain mutable.
 *
 * `original` must be the exact source value copied into `copy`, including the matching subtree
 * when only part of a larger clone is passed.
 */
function deepFreezeCopy<T>(
  copy: T,
  original: unknown,
  seen = new WeakSet<object>()
): T {
  if (Object.is(copy, original)) {
    return copy;
  }
  const object = copy as any;
  if (seen.has(object)) {
    return copy;
  }
  seen.add(object);
  try {
    Object.freeze(object);
  } catch (error) {
    // Typed-array elements cannot be frozen, but copied custom properties still can.
    if (!(error instanceof TypeError) || !ArrayBuffer.isView(object)) {
      throw error;
    }
  }
  Object.getOwnPropertyNames(object).forEach((prop) => {
    const value = object[prop];
    if (
      value !== null &&
      (typeof value === 'object' || typeof value === 'function') &&
      !Object.isFrozen(value)
    ) {
      const source =
        original !== null &&
        (typeof original === 'object' || typeof original === 'function')
          ? (original as any)[prop]
          : undefined;
      deepFreezeCopy(value, source, seen);
    }
  });
  return copy;
}

/**
 * The values a notice carries, frozen. Values the chat already froze go out as they are. Any other value is copied
 * first, so a handler's edit reaches neither the chat's stored data nor an object the host passed in. Values copied
 * together keep sharing what they shared.
 */
function readOnlyValues<T extends Record<string, unknown>>(values: T): T {
  const isFrozen = Object.values(values).every(
    (value) =>
      value === null ||
      value === undefined ||
      typeof value !== 'object' ||
      Object.isFrozen(value)
  );
  return isFrozen ? values : deepFreezeCopy(cloneDeep(values), values);
}

export { deepFreeze, deepFreezeCopy, readOnlyValues };
