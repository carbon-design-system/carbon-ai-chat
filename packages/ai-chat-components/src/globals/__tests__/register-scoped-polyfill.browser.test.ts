/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Vitest runs each browser test file in its own iframe. Load the shim before
// Lit or element classes; importing it into native tests would replace the
// environment being tested.
import '@webcomponents/scoped-custom-element-registry';
import { scopedRegistryTests } from './scoped-registry.js';

describe('defineCustomElement with the scoped registry polyfill', () => {
  scopedRegistryTests('registry');
});
