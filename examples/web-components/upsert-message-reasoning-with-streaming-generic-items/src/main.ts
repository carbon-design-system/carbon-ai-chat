/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import '@carbon/ai-chat/dist/es/web-components/cds-aichat-custom-element/index.js';
import './reasoning-summary.css';

import {
  type BusEvent,
  BusEventType,
  type BusEventUserDefinedResponse,
  type ChatInstance,
  type PublicConfig,
} from '@carbon/ai-chat';
import { html, LitElement } from 'lit';
import { customElement, state } from 'lit/decorators.js';

import { customSendMessage } from './customSendMessage';

interface ReasoningSummaryPayload {
  user_defined_type: 'reasoning_summary';
  summary: string;
  citations?: string[];
}

function isUserDefinedResponse(
  event: BusEvent
): event is BusEventUserDefinedResponse {
  return event.type === BusEventType.USER_DEFINED_RESPONSE;
}

// Checks the payload's shape at runtime, so the render code can trust its fields.
function isReasoningSummary(value: unknown): value is ReasoningSummaryPayload {
  return (
    typeof value === 'object' &&
    value !== null &&
    'user_defined_type' in value &&
    value.user_defined_type === 'reasoning_summary' &&
    'summary' in value &&
    typeof value.summary === 'string'
  );
}

const config: PublicConfig = {
  messaging: {
    customSendMessage,
  },
  layout: {
    // Drop the default chrome frame so the chat fills the host element edge to edge.
    showFrame: false,
  },
  // Open the chat immediately so the reasoning scenarios are visible on load.
  openChatByDefault: true,
};

@customElement('my-app')
export class Demo extends LitElement {
  // Render in the light DOM so the global reasoning-summary.css (imported above)
  // styles the user_defined summary cards.
  createRenderRoot() {
    return this;
  }

  @state()
  accessor instance!: ChatInstance;

  @state()
  accessor summariesBySlotName: Record<string, ReasoningSummaryPayload> = {};

  onBeforeRender = (instance: ChatInstance) => {
    this.instance = instance;
    instance.on({
      type: BusEventType.USER_DEFINED_RESPONSE,
      handler: (event: BusEvent) => {
        if (isUserDefinedResponse(event)) {
          this.handleUserDefinedResponse(event);
        }
      },
    });
  };

  handleUserDefinedResponse = (event: BusEventUserDefinedResponse) => {
    const { slot, message } = event.data;
    if (!slot || !isReasoningSummary(message.user_defined)) {
      return;
    }
    this.summariesBySlotName = {
      ...this.summariesBySlotName,
      [slot]: message.user_defined,
    };
  };

  renderUserDefinedSlots() {
    return Object.entries(this.summariesBySlotName).map(([slot, payload]) => {
      return html`
        <div slot=${slot}>
          <div class="reasoning-summary">
            <div class="reasoning-summary__eyebrow">Step summary</div>
            <div class="reasoning-summary__body">${payload.summary}</div>
            ${
              payload.citations && payload.citations.length
                ? html`<ul class="reasoning-summary__citations">
                    ${payload.citations.map(
                      (citation) => html`<li>${citation}</li>`
                    )}
                  </ul>`
                : null
            }
          </div>
        </div>
      `;
    });
  }

  render() {
    return html`
      <cds-aichat-custom-element
        class="chat-custom-element"
        .onBeforeRender=${this.onBeforeRender}
        .messaging=${config.messaging}
        .layout=${config.layout}
        .openChatByDefault=${config.openChatByDefault}
        >${this.renderUserDefinedSlots()}</cds-aichat-custom-element
      >
    `;
  }
}
