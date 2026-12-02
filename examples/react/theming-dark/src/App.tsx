/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Example: Carbon AI Chat — Theming / Dark theme
 *
 * Demonstrates: giving a page that loads no Carbon CSS a dark Carbon theme.
 * `./styles.scss` writes Carbon's g100 tokens on `:root`. The chat and the
 * host header both read those tokens, so the page and the chat match. The
 * chat config sets no theme of its own.
 *
 * APIs exercised:
 *   - `ChatCustomElement` from `@carbon/ai-chat`
 *   - `PublicConfig.layout.showFrame`
 *   - `PublicConfig.openChatByDefault`
 *   - `PublicConfig.messaging.customSendMessage` (see `./customSendMessage.ts`)
 *
 * Start reading at: `./styles.scss`, then the `config` constant below.
 */

import { ChatCustomElement, PublicConfig } from '@carbon/ai-chat';
import React from 'react';
import { createRoot } from 'react-dom/client';

import { customSendMessage } from './customSendMessage';
// The only Carbon CSS on the page: theme tokens, no component styles.
import './styles.scss';

const config: PublicConfig = {
  messaging: {
    // Wire a client-side mock so the example runs with no backend; swap this
    // for a real handler that calls your service in production.
    customSendMessage,
  },
  layout: {
    // Hide the default chat frame so the custom element fills the space
    // below the host header.
    showFrame: false,
  },
  // Auto-open the conversation on mount so readers land in the chat view
  // rather than having to click a launcher first.
  openChatByDefault: true,
};

function App() {
  return <ChatCustomElement className="chat-custom-element" {...config} />;
}

const root = createRoot(document.querySelector('#root') as Element);

root.render(<App />);
