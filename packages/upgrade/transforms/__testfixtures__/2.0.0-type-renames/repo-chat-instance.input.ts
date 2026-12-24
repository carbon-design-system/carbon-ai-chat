/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatSDKInstance } from './ChatSDKInstance.js';
import type { ChatInstanceInput } from './ChatInstanceInput';

/**
 * The prebuilt chat's instance. It extends
 * {@link ChatSDKInstance | the shared instance}, and {@link ChatInstance.input}
 * holds the input. {@inheritDoc ChatSDKInstance.messaging}
 */
export interface ChatInstance extends ChatSDKInstance {
  input: ChatInstanceInput;
  self(): ChatInstance;
}
