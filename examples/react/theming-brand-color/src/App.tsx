/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Example: Carbon AI Chat — Theming / Brand color override
 *
 * Demonstrates: replacing Carbon's blue brand color with purple on a page
 * that loads no Carbon CSS. `./styles.scss` starts from Carbon's white theme,
 * moves every blue brand token to the purple ramp, and writes the result on
 * `:root`. The chat reads those tokens; its config sets no theme of its own.
 * Send `brand` to see links, buttons, and focus in the brand color.
 *
 * APIs exercised:
 *   - `ChatCustomElement` from `@carbon/ai-chat`
 *   - `PublicConfig.layout.showFrame`
 *   - `PublicConfig.openChatByDefault`
 *   - `PublicConfig.messaging.customSendMessage` (see `./customSendMessage.ts`
 *     and `./brandReply.ts`)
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
