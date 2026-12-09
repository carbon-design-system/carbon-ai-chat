/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  ChatUIInstance,
  ServiceDeskErrorType,
  ChatUILifecycleConfig,
  ErrorType,
  ChatUIUploadConfig,
} from '@carbon/ai-chat';

export function onError(instance: ChatUIInstance, type: ErrorType) {
  return type === ErrorType.RENDER ? ServiceDeskErrorType.CONNECTING : null;
}

export const upload: ChatUIUploadConfig | undefined = undefined;
export const lifecycle: ChatUILifecycleConfig | undefined = undefined;
