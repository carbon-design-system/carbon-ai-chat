/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Example: Carbon AI Chat — Upsert message / Reasoning steps (controlled)
 *
 * Demonstrates: a controlled reasoning-step flow where the host drives the
 * in-progress affordance with `instance.updateIsMessageLoadingCounter` and the
 * parent `reasoning.open_state` is held `CLOSE` so the panel stays collapsed
 * even though every individual step inside is marked `OPEN` — all delivered
 * through `upsertMessage` instead of the chunk-based streaming API.
 *
 * APIs exercised:
 *   - `Chat`
 *   - `instance.messaging.upsertMessage` (reasoning updates)
 *   - `instance.updateIsMessageLoadingCounter` (custom loading affordance)
 *   - `ReasoningStepOpenState` (controlled open/closed state)
 *
 * Start reading at: `App()`, then `./scenarios.ts` for the runner.
 */

import { Chat, PublicConfig } from '@carbon/ai-chat';
import React from 'react';
import { createRoot } from 'react-dom/client';

import { customSendMessage } from './customSendMessage';
import '@carbon/styles/css/styles.css';

const config: PublicConfig = {
  messaging: {
    customSendMessage,
  },
  layout: {
    // Render the chat without the default header frame so the canvas is full-bleed.
    showFrame: false,
  },
  // Skip the launcher so the demo lands directly on the chat surface.
  openChatByDefault: true,
  // There's no launcher to reopen the chat, so hide the minimize button.
  header: { hideMinimizeButton: true },
};

function App() {
  return <Chat className="chat-custom-element" {...config} />;
}

const root = createRoot(document.querySelector('#root') as Element);

root.render(<App />);
