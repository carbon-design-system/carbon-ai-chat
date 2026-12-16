/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Example: Carbon AI Chat — File upload
 *
 * Demonstrates: enabling the file-attachment button via `upload.isOn` and
 * wiring an `onFileUpload` handler so attached files become
 * `ExternalFileReference` payloads on the next user message.
 *
 * APIs exercised:
 *   - `Chat`
 *   - `PublicConfig.upload.isOn`
 *   - `PublicConfig.upload.onFileUpload` (see `./mockOnFileUpload.ts`)
 *   - `PublicConfig.messaging.customSendMessage` (see `./customSendMessage.ts`)
 *
 * Start reading at: the `config` constant below, then `./mockOnFileUpload.ts`.
 */

import { Chat, PublicConfig } from '@carbon/ai-chat';
import React from 'react';
import { createRoot } from 'react-dom/client';

import { customSendMessage } from './customSendMessage';
import { mockOnFileUpload } from './mockOnFileUpload';
import '@carbon/styles/css/styles.css';

const config: PublicConfig = {
  messaging: {
    // Route outbound messages to a local handler so the example runs without a backend.
    customSendMessage,
  },
  upload: {
    // Enables the paperclip attachment button in the input area.
    isOn: true,
    // Per-file upload handler; resolves to a StructuredData payload that becomes a user-message attachment.
    onFileUpload: mockOnFileUpload,
  },
  layout: {
    // Removes the default chat frame so the embedded fullscreen layout fills the host element.
    showFrame: false,
  },
  // Auto-opens the chat on load so the example is interactive without a launcher click.
  openChatByDefault: true,
  // There's no launcher to reopen the chat, so hide the minimize button.
  header: { hideMinimizeButton: true },
};

function App() {
  return <Chat className="chat-custom-element" {...config} />;
}

const root = createRoot(document.querySelector('#root') as Element);

root.render(<App />);
