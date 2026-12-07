/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { PendingUpload } from '@carbon/ai-chat-components/es/components/aichat-file-uploads/types.js';

/**
 * Whether there is anything to send. A staged file is content on its own, so a
 * file with no caption is a valid message — the industry-standard behavior, and
 * what the attach affordance implies.
 *
 * Deliberately keyed on staged uploads rather than on structured data at large: a
 * host can park its own fields on `structured_data` via
 * `instance.input.updateStructuredData`, and a hidden sidecar must not make an
 * empty composer sendable. Attaching a file is a visible, deliberate act; a host
 * setting a field is not.
 */
function hasSendableInput(
  text: string,
  pendingUploads?: readonly PendingUpload[]
): boolean {
  if (text?.trim()) {
    return true;
  }

  return Boolean(
    pendingUploads?.length &&
    !pendingUploads.every((upload) => upload.status === 'error')
  );
}

/**
 * Whether a file is still transferring.
 *
 * `send` refuses to send during a transfer, so the Send control has to be
 * disabled for the same window. Left enabled it would light up and throw.
 */
function hasInFlightUpload(pendingUploads?: readonly PendingUpload[]): boolean {
  return Boolean(
    pendingUploads?.some((upload) => upload.status === 'uploading')
  );
}

export { hasInFlightUpload, hasSendableInput };
