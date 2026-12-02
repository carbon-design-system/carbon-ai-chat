/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Example: Carbon AI Chat — Theming / Brand color override (Web components)
 *
 * Demonstrates: replacing Carbon's blue brand color with purple on a page
 * that loads no Carbon CSS. `./styles.scss` starts from Carbon's white theme,
 * moves every blue brand token to the purple ramp, and writes the result on
 * `:root`. The chat reads those tokens; its config sets no theme of its own.
 * Send `brand` to see links, buttons, and focus in the brand color.
 *
 * APIs exercised:
 *   - `<cds-aichat-custom-element>` (custom element)
 *   - `PublicConfig.layout.showFrame`
 *   - `PublicConfig.openChatByDefault`
 *   - `PublicConfig.messaging.customSendMessage` (see `./customSendMessage.ts`
 *     and `./brandReply.ts`)
 *
 * Start reading at: `./styles.scss`, then the `config` constant and
 * `render()` below.
 */

import '@carbon/ai-chat/dist/es/web-components/cds-aichat-custom-element/index.js';
// Imported here, not into a shadow root, so the tokens land on the
// document's `:root`, where the chat looks for them.
import './styles.scss';

import { type PublicConfig } from '@carbon/ai-chat';
import { css, html, LitElement } from 'lit';
import { customElement } from 'lit/decorators.js';

import { customSendMessage } from './customSendMessage';

const config: PublicConfig = {
  messaging: {
    // route outbound messages through a client-side mock so this example runs
    // without a back end; see `./customSendMessage.ts`.
    customSendMessage,
  },
  layout: {
    // hide the default rounded chat frame so the chat fills the space below
    // the host header edge-to-edge.
    showFrame: false,
  },
  // skip the launcher/closed state, so the conversation is visible from
  // first paint.
  openChatByDefault: true,
};

@customElement('my-app')
export class Demo extends LitElement {
  // The header reads the chat header's tokens, so the page's bar and the
  // chat's bar read as one surface.
  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
      block-size: 100vh;
    }

    .host-header {
      flex: none;
      padding: 1rem;
      background-color: var(--cds-chat-shell-background);
      border-block-end: 1px solid var(--cds-border-subtle-01);
      color: var(--cds-text-primary);
    }

    .host-header__title {
      margin: 0;
      font-size: 1rem;
      font-weight: 600;
    }

    .chat-custom-element {
      flex: 1;
      min-block-size: 0;
    }
  `;

  render() {
    return html`
      <header class="host-header">
        <h1 class="host-header__title">Brand color host page</h1>
      </header>
      <cds-aichat-custom-element
        .messaging=${config.messaging}
        .layout=${config.layout}
        .openChatByDefault=${config.openChatByDefault}
        class="chat-custom-element"></cds-aichat-custom-element>
    `;
  }
}
