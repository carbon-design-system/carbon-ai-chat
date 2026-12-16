/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Example: Carbon AI Chat — Prompt line history mechanism (Web Components)
 *
 * Demonstrates: registering a keyboard-only Tiptap extension on the chat input
 * that intercepts ArrowUp / ArrowDown to cycle through previously sent messages
 * — shell-style — using `instance.input.updateContent` + `textToDoc` to write
 * recalled entries back into the editor. A shared `HistoryState` object ties
 * the keyboard extension to the `customSendMessage` handler so no framework
 * state or event bus subscription is needed.
 *
 * APIs exercised:
 *   - `<cds-aichat>` + `.onBeforeRender` property
 *   - `PublicConfig.input.tiptap.extensions` (the history keyboard extension)
 *   - `PublicConfig.layout.showFrame` / `openChatByDefault`
 *   - `instance.input.updateContent` + `textToDoc` / `getRawText`
 *
 * Start reading at: the module-scope constants, then the `Demo` class.
 */

import '@carbon/ai-chat/es/web-components/cds-aichat/index.js';
import '@carbon/styles/css/styles.css';
import { type ChatInstance, type PublicConfig } from '@carbon/ai-chat';
import { css, html, LitElement } from 'lit';
import { customElement } from 'lit/decorators.js';

import { createCustomSendMessage } from './customSendMessage';
import { createHistoryExtension, createHistoryState } from './historyExtension';

// These three constants are created at module scope — outside the component —
// so their references are stable across re-renders. Recreating `historyState`
// would reset history; recreating `historyExtension` would cause Tiptap to
// rebuild the editor on every render.
const historyState = createHistoryState();
const historyExtension = createHistoryExtension(historyState);
const sendMessage = createCustomSendMessage(historyState);

// Module-scope so the reference is stable across renders — a fresh `input`
// object (or `tiptap.extensions` array) would make the editor recreate.
const config: PublicConfig = {
  messaging: { customSendMessage: sendMessage },
  layout: {
    showFrame: false,
  },
  openChatByDefault: true,
  // There's no launcher to reopen the chat, so hide the minimize button.
  header: { hideMinimizeButton: true },
  input: {
    // Register the history keyboard extension. A non-empty `extensions`
    // array causes `resolvePromptLineMode` to switch the input to Tiptap
    // rich mode automatically — no extra config needed.
    tiptap: { extensions: [historyExtension] },
  },
};

@customElement('my-app')
export class Demo extends LitElement {
  static styles = css`
    .chat-custom-element {
      height: 100vh;
      width: 100vw;
    }
  `;

  private onBeforeRender = (instance: ChatInstance) => {
    historyState.instance = instance;
  };

  render() {
    return html`
      <cds-aichat
        class="chat-custom-element"
        .messaging=${config.messaging}
        .input=${config.input}
        .layout=${config.layout}
        .openChatByDefault=${config.openChatByDefault}
        .header=${config.header}
        .onBeforeRender=${this.onBeforeRender}></cds-aichat>
    `;
  }
}
