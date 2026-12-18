/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { consoleError } from '../../sdk/utils/miscUtils';

/**
 * Gets the computed value of a CSS custom property (CSS variable).
 */
function getCSSVariableValue(
  variableName: string,
  element = document.documentElement
): string | null {
  try {
    const computedStyle = getComputedStyle(element);
    const value = computedStyle.getPropertyValue(variableName).trim();
    return value || null;
  } catch (error) {
    consoleError(`Error getting CSS variable "${variableName}": ${error}`);
    return null;
  }
}

export { getCSSVariableValue };
