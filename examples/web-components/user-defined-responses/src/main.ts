/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Example: Carbon AI Chat — User-defined responses (Web components)
 *
 * Demonstrates: rendering `user_defined` response items via
 * `renderUserDefinedResponse` (returning an HTMLElement), with
 * `instance.state.select` tracking the newest response in `state.messages`.
 * Tracked elements are stored in a Map so the parent component can mutate
 * their content as the newest response changes.
 *
 * APIs exercised:
 *   - `<cds-aichat-custom-element>`
 *   - `renderUserDefinedResponse` (returns an `HTMLElement`)
 *   - `instance.state.get` / `instance.state.select` for the newest response in `messages`
 *   - `MessageResponseTypes.USER_DEFINED` (see `./customSendMessage.ts`)
 *
 * Start reading at: `renderUserDefinedCallback` and the `updated()` hook.
 */

import '@carbon/ai-chat/dist/es/web-components/cds-aichat-custom-element/index.js';

import type {
  ChatInstance,
  Message,
  PublicConfig,
  RenderUserDefinedState,
  UserDefinedItem,
} from '@carbon/ai-chat';
import { html, LitElement, css, PropertyValues } from 'lit';
import { customElement, state } from 'lit/decorators.js';

import { customSendMessage } from './customSendMessage';

const config: PublicConfig = {
  // Routes outgoing messages through the local mock instead of a real backend so the example runs offline.
  messaging: {
    customSendMessage,
  },
  layout: {
    // Drops the default chat chrome so the embedded custom element fills the host frame cleanly.
    showFrame: false,
  },
  // Opens the chat immediately so visitors land directly on the user-defined render demo without an extra click.
  openChatByDefault: true,
};

// The newest response in the conversation, whether or not its turn has ended. Requests have `input` and responses have `output`, so this skips the user's messages.
function newestResponseID(messages: readonly Message[]): string | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if ('output' in messages[index]) {
      return messages[index].id ?? null;
    }
  }
  return null;
}

interface TrackedElementData {
  text: string;
  fullMessageId?: string;
}

@customElement('my-app')
export class Demo extends LitElement {
  static styles = css`
    .chat-custom-element {
      height: 100vh;
      width: 100vw;
    }

    .external {
      background: green;
      color: #fff;
      padding: 1rem;
    }
  `;

  @state()
  accessor latestResponseID: string | null = null;

  // Each rendered user_defined element is kept alongside its source data so `updated()` can re-render its content imperatively when `latestResponseID` changes; the chat owns these nodes' lifetimes, not Lit.
  private _userDefinedElements = new Map<HTMLElement, TrackedElementData>();

  onBeforeRender = (instance: ChatInstance) => {
    // Seed from the current state so the very first render reflects an existing response when the chat reopens with history.
    const initialState = instance.state.get();
    this.latestResponseID = newestResponseID(initialState.messages);

    // instance.state.select mirrors the newest response ID into a reactive @state so Lit's `updated()` lifecycle fires and tracked elements can refresh. The listener runs only when that ID changes, not on every new message.
    instance.state.select(
      (state) => newestResponseID(state.messages),
      (responseID) => {
        this.latestResponseID = responseID;
      }
    );
  };

  protected updated(changedProperties: PropertyValues): void {
    // Lit cannot re-render the chat-owned children declaratively, so when the tracked id changes we walk the Map and mutate each detached element directly.
    if (changedProperties.has('latestResponseID')) {
      for (const [el, data] of this._userDefinedElements) {
        // Drop entries whose host node has been removed from the DOM by the chat to keep the Map from leaking across long sessions.
        if (!el.isConnected) {
          this._userDefinedElements.delete(el);
          continue;
        }
        this.updateElementContent(el, data);
      }
    }
  }

  private updateElementContent(el: HTMLElement, data: TrackedElementData) {
    const isLatest =
      Boolean(this.latestResponseID) &&
      data.fullMessageId === this.latestResponseID;
    el.innerHTML = `
      ${data.text}
      <div>Latest response id: ${this.latestResponseID ?? 'none yet'}</div>
      <div>Is this the most recent message? ${isLatest ? 'Yes' : 'Nope'}</div>
    `;
  }

  renderUserDefinedCallback = (
    state: RenderUserDefinedState,
    _instance: ChatInstance
  ): HTMLElement | null => {
    const messageItem = state.messageItem as UserDefinedItem | undefined;

    // Only claim items this example produced; returning null for anything else lets the chat fall back to its default rendering.
    if (
      messageItem?.user_defined?.user_defined_type === 'my_unique_identifier'
    ) {
      const el = document.createElement('div');
      el.className = 'external';
      const data: TrackedElementData = {
        text: messageItem.user_defined.text as string,
        fullMessageId: state.fullMessage?.id,
      };
      // Register before the first paint so the element is already tracked if `latestResponseID` flips on the very next tick.
      this._userDefinedElements.set(el, data);
      this.updateElementContent(el, data);
      return el;
    }

    return null;
  };

  render() {
    return html`
      <cds-aichat-custom-element
        .messaging=${config.messaging}
        .layout=${config.layout}
        .openChatByDefault=${config.openChatByDefault}
        .onBeforeRender=${this.onBeforeRender}
        .renderUserDefinedResponse=${this.renderUserDefinedCallback}
        class="chat-custom-element"></cds-aichat-custom-element>
    `;
  }
}
