/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { useSelector } from './useSelector.js';
import { getCarbonTheme, selectCarbonTheme } from '../utils/carbonTheme.js';

export function useCarbonTheme() {
  return getCarbonTheme(useSelector(selectCarbonTheme));
}
