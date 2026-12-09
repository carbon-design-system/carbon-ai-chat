/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatInstance } from './ChatSDKInstance.js';
import type { ChatUIInstanceInput } from './ChatInstanceInput';

/**
 * The prebuilt chat's instance. It extends
 * {@link ChatInstance | the shared instance}, and {@link ChatUIInstance.input}
 * holds the input. {@inheritDoc ChatInstance.messaging}
 */
export interface ChatUIInstance extends ChatInstance {
  input: ChatUIInstanceInput;
  self(): ChatUIInstance;
}
