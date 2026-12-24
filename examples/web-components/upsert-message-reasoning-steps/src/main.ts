/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Example: Carbon AI Chat — Upsert message / Reasoning steps (Web components)
 *
 * Demonstrates: two reasoning-streaming UX patterns — discrete `ReasoningStep`
 * items (the default behavior) and a single long-form `reasoning.content`
 * trace — picked via a dropdown on the welcome message, all delivered through
 * `upsertMessage` instead of the chunk-based streaming API.
 *
 * APIs exercised:
 *   - `<cds-aichat>`
 *   - `instance.messaging.upsertMessage` (reasoning updates)
 *
 * Start reading at: `./scenarios.ts` for the two runners.
 */

import '@carbon/ai-chat/es/web-components/cds-aichat/index.js';

import { type ChatInstance, type PublicConfig } from '@carbon/ai-chat';
import { css, html, LitElement } from 'lit';
import { customElement, state } from 'lit/decorators.js';

import { customSendMessage } from './customSendMessage';

const config: PublicConfig = {
  messaging: {
    // Route every user turn through the local mock so the example can drive
    // reasoning updates via upsertMessage without a backend.
    customSendMessage,
  },
  layout: {
    // Drop the default chrome frame so the chat fills the host element edge to edge.
    showFrame: false,
  },
  // Open the chat immediately so the reasoning scenarios are visible on load.
  openChatByDefault: true,
  // There's no launcher to reopen the chat, so hide the minimize button.
  header: { hideMinimizeButton: true },
};

@customElement('my-app')
export class Demo extends LitElement {
  static styles = css`
    .chat-custom-element {
      height: 100vh;
      width: 100vw;
    }
  `;

  @state()
  accessor instance!: ChatInstance;

  onBeforeRender = (instance: ChatInstance) => {
    this.instance = instance;
  };

  render() {
    return html`
      <cds-aichat
        class="chat-custom-element"
        .onBeforeRender=${this.onBeforeRender}
        .messaging=${config.messaging}
        .layout=${config.layout}
        .openChatByDefault=${config.openChatByDefault}
        .header=${config.header}></cds-aichat>
    `;
  }
}
