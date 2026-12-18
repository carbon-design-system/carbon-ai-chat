/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  ChatInstance,
  ErrorType,
  LifecycleConfig,
  OnErrorType,
  UploadConfig,
} from '@carbon/ai-chat';

export function onError(instance: ChatInstance, type: OnErrorType) {
  return type === OnErrorType.RENDER ? ErrorType.CONNECTING : null;
}

export const upload: UploadConfig | undefined = undefined;
export const lifecycle: LifecycleConfig | undefined = undefined;
