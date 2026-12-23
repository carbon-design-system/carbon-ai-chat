/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { useSharedSelector } from './useSharedSelector.js';
import { selectShouldSanitizeHTML } from '../utils/shouldSanitizeHTML.js';

export function useShouldSanitizeHTML() {
  return useSharedSelector(selectShouldSanitizeHTML);
}
