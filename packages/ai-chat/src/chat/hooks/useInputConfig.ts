/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { shallowEqual } from '../../sdk/store/appStore.js';
import { selectInputConfig } from '../utils/inputConfig.js';
import { useSelector } from './useSelector.js';

export function useInputConfig() {
  return useSelector(selectInputConfig, shallowEqual);
}
