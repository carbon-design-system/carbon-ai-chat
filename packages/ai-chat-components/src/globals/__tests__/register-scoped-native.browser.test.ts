/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { scopedRegistryTests } from './scoped-registry.js';

// The browser project also runs engines without native scoped registries.
// The Chromium example suite requires native support, so its native proof
// cannot pass by skipping.
const nativeDescribe =
  'customElementRegistry' in ShadowRoot.prototype ? describe : describe.skip;
nativeDescribe('defineCustomElement with a native scoped registry', () => {
  scopedRegistryTests('customElementRegistry');
});
