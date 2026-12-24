/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * File: mockOnFileUpload.ts
 *
 * Mock implementations of `UploadConfig.onFileUpload` and the matching
 * server-side echo responder used by `customSendMessage`.
 *
 * Demonstrates: returning an `ExternalFileReference` wrapped in
 * `StructuredData` from `onFileUpload` so the chat appends it to the
 * next user turn, plus parsing those references back out of
 * `MessageRequest.input.structured_data` on the assistant side.
 *
 * Also demonstrates the failure path: throwing from `onFileUpload` marks the
 * attachment as errored and blocks sending until the user removes it.
 *
 * Returning `name` and `mime_type` on the reference is what lets the chat render
 * the attachment as a chip in the user's message bubble, and what lets that chip
 * come back if the conversation is restored from history.
 *
 * APIs exercised:
 *   - `UploadConfig.onFileUpload`
 *   - `ExternalFileReference`, `StructuredData`, `StructuredField`
 *   - `ChatUIInstance.messaging.addMessage`
 *
 * Start reading at: `mockOnFileUpload`, then `doFileUploadResponse`.
 */

import {
  ChatUIInstance,
  ExternalFileReference,
  MessageRequest,
  MessageResponseTypes,
  StructuredData,
  StructuredField,
} from '@carbon/ai-chat';
import { uuid } from '@carbon/ai-chat-components/es/globals/utils/uuid.js';

/**
 * Mock `UploadConfig.onFileUpload` handler.
 *
 * Simulates a 1-second server-side upload, then returns a {@link StructuredData}
 * containing an {@link ExternalFileReference} with the file's metadata. A file
 * whose name contains "fail" is rejected instead, so the example can show the
 * errored-attachment state.
 *
 * In a real integration this function would POST the file to a backend and
 * return the server-assigned reference instead.
 */
// Replace with a real production implementation that POSTs `file` to
// your storage backend and returns the server-assigned reference.
async function mockOnFileUpload(
  file: File,
  abortSignal: AbortSignal
): Promise<StructuredData> {
  // The chat passes an `AbortSignal` so the user can cancel an in-flight
  // upload from the attachment chip; we wire `setTimeout`/`abort` together
  // and reject with an `AbortError` so the chat marks the file as canceled.
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, 1000);

    abortSignal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new DOMException('Upload aborted', 'AbortError'));
      },
      { once: true }
    );
  });

  // The failure path. `onFileUpload` reports a rejected upload by throwing. The
  // `Error`'s message becomes the reason the chat shows on the chip and above the input.
  // The chat supplies the title and the "remove the attachment" step, so state only the
  // reason here. Throwing after the delay mirrors a server that accepts the file, then
  // refuses it. The chip moves from uploading to error, and the chat blocks sending
  // until you remove it. Attach a file named `fail.txt` to see it.
  if (file.name.toLowerCase().includes('fail')) {
    throw new Error('The server rejected this file after a virus scan.');
  }

  // Shape required by the chat: `type: "reference"` + a stable `id` is
  // what `customSendMessage` uses to look the file back up on the next turn.
  const reference: ExternalFileReference = {
    type: 'reference',
    id: uuid(),
    name: file.name,
    mime_type: file.type || 'application/octet-stream',
    size: file.size,
  };

  // Returning the reference inside a `StructuredData.fields[]` entry of
  // `type: "file"` is what causes the chat to attach it to the next
  // outgoing `MessageRequest` instead of sending it as a separate event.
  const contributedData: StructuredData = {
    fields: [
      {
        id: 'file',
        type: 'file',
        value: reference,
      } satisfies StructuredField,
    ],
  };

  return contributedData;
}

/**
 * Formats a file size in bytes into a human-readable string.
 */
function formatBytes(bytes: number): string {
  if (bytes === 0) {
    return '0 bytes';
  }
  if (bytes < 1024) {
    return `${bytes} bytes`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Mock server response handler for messages that contain file attachments.
 *
 * Inspects `request.input.structured_data` for `file`-typed fields and responds
 * with a text message summarising the metadata of every file received — this is
 * what your *server* sees, not how the user sees the attachment. The chat already
 * renders a chip per uploaded file in the user's own message bubble; this echo
 * exists to show the fields arriving server-side.
 */
// Replace with a real production implementation that returns the
// assistant's actual reply; this mock only echoes the uploaded file
// metadata so the demo is self-contained.
function doFileUploadResponse(
  request: MessageRequest,
  instance: ChatUIInstance
): void {
  const fields = request.input.structured_data?.fields ?? [];
  const fileFields = fields.filter((f) => f.type === 'file');

  if (fileFields.length === 0) {
    return;
  }

  // A `file` field's `value` may be either a single `ExternalFileReference`
  // or an array of them depending on how the producer batched uploads, so
  // both shapes are normalised into a flat list before rendering.
  const refs: ExternalFileReference[] = [];
  for (const field of fileFields) {
    const value = field.value;
    if (Array.isArray(value)) {
      for (const v of value) {
        if (v && typeof v === 'object' && v.type === 'reference') {
          refs.push(v as ExternalFileReference);
        }
      }
    } else if (
      value &&
      typeof value === 'object' &&
      (value as ExternalFileReference).type === 'reference'
    ) {
      refs.push(value as ExternalFileReference);
    }
  }

  if (refs.length === 0) {
    return;
  }

  const lines: string[] = [
    refs.length === 1
      ? '📎 **File received by the mock server:**'
      : `📎 **${refs.length} files received by the mock server:**`,
    '',
  ];

  for (const ref of refs) {
    lines.push(`**${ref.name ?? 'unnamed'}**`);
    lines.push(`- Server ID: \`${ref.id}\``);
    if (ref.mime_type) {
      lines.push(`- Type: ${ref.mime_type}`);
    }
    if (ref.size !== undefined) {
      lines.push(`- Size: ${formatBytes(ref.size)}`);
    }
    lines.push('');
  }

  instance.messaging.addMessage({
    output: {
      generic: [
        {
          response_type: MessageResponseTypes.TEXT,
          text: lines.join('\n').trimEnd(),
        },
      ],
    },
  });
}

export { mockOnFileUpload, doFileUploadResponse };
