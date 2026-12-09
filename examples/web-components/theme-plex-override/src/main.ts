/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import './styles.scss';
import '@carbon/ai-chat/dist/es/web-components/cds-aichat-container/index.js';

import {
  BusEventType,
  type ChatUIInstance,
  type ChatUIConfig,
  type RenderUserDefinedState,
  type UserDefinedItem,
} from '@carbon/ai-chat';
import { html, LitElement, css, PropertyValues } from 'lit';
import { customElement, state } from 'lit/decorators.js';

import { customSendMessage } from './customSendMessage';

const config: ChatUIConfig = {
  messaging: {
    customSendMessage,
  },
};

interface TrackedElementData {
  text: string;
  fullMessageId?: string;
}

@customElement('my-app')
export class Demo extends LitElement {
  static styles = css`
    .external {
      background: green;
      color: #fff;
      padding: 1rem;
    }
  `;

  @state()
  accessor instance!: ChatUIInstance;

  @state()
  accessor activeResponseID: string | null = null;

  /**
   * Tracks callback-rendered elements so we can update their content
   * when parent state (activeResponseID) changes.
   */
  private _userDefinedElements = new Map<HTMLElement, TrackedElementData>();

  onBeforeRender = (instance: ChatUIInstance) => {
    // Set the instance in state.
    this.instance = instance;
    const initialState = instance.getState();
    this.activeResponseID = initialState.activeResponseID ?? null;

    instance.on({
      type: BusEventType.STATE_CHANGE,
      handler: (event: any) => {
        if (
          event.previousState?.activeResponseID !==
          event.newState?.activeResponseID
        ) {
          this.activeResponseID = event.newState.activeResponseID ?? null;
        }
      },
    });
  };

  /**
   * When activeResponseID changes, update all tracked user_defined elements
   * so the "is this the most recent message" display stays current.
   */
  protected updated(changedProperties: PropertyValues): void {
    if (changedProperties.has('activeResponseID')) {
      for (const [el, data] of this._userDefinedElements) {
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
      Boolean(this.activeResponseID) &&
      data.fullMessageId === this.activeResponseID;
    el.innerHTML = `
      ${data.text}
      <div>Latest response id: ${this.activeResponseID ?? 'none yet'}</div>
      <div>Is this the most recent message? ${isLatest ? 'Yes' : 'Nope'}</div>
    `;
  }

  /**
   * Callback to render user_defined responses. The library manages event listening, slot tracking,
   * streaming state, and element lifecycle. We just return an HTMLElement.
   */
  renderUserDefinedCallback = (
    state: RenderUserDefinedState,
    _instance: ChatUIInstance
  ): HTMLElement | null => {
    const messageItem = state.messageItem as UserDefinedItem | undefined;

    if (
      messageItem?.user_defined?.user_defined_type === 'my_unique_identifier'
    ) {
      const el = document.createElement('div');
      el.className = 'external';
      const data: TrackedElementData = {
        text: messageItem.user_defined.text as string,
        fullMessageId: state.fullMessage?.id,
      };
      this._userDefinedElements.set(el, data);
      this.updateElementContent(el, data);
      return el;
    }

    return null;
  };

  render() {
    return html`
      <cds-aichat-container
        .onBeforeRender=${this.onBeforeRender}
        .messaging=${config.messaging}
        .renderUserDefinedResponse=${this.renderUserDefinedCallback}></cds-aichat-container>
    `;
  }
}
