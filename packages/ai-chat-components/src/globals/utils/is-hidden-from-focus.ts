/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Whether `element`, or anything it is rendered inside, is `inert` or has
 * `aria-hidden="true"`.
 *
 * `closest()` stops at a shadow root, so it misses a hidden wrapper in a
 * parent component's shadow tree, such as a closed chat panel. This follows
 * the flat tree instead: a slotted element continues through its slot, and an
 * element at the top of a shadow tree continues through its host.
 */
export function isHiddenFromFocus(element: Element): boolean {
  let current: Element | null = element;
  while (current) {
    if (current.matches('[inert], [aria-hidden="true"]')) {
      return true;
    }
    current =
      current.assignedSlot ??
      current.parentElement ??
      (current.getRootNode() as ShadowRoot).host ??
      null;
  }
  return false;
}
