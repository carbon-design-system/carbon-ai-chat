/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { html } from 'lit';
import { property } from 'lit/decorators.js';
import { defineCustomElement } from '@carbon/ai-chat-components/es/globals/register.js';
import { prefix } from '@carbon/ai-chat-components/es/globals/settings.js';
import { NativeChatView } from '../../shared/NativeChatView.js';

class ConfirmationBody extends NativeChatView {
  static is = `${prefix}-aichat-confirmation-body`;

  @property({ attribute: false })
  panelTitle = '';

  @property({ attribute: false })
  message = '';

  protected onViewConnected() {}

  protected renderView() {
    return html`<div class="cds-aichat--confirm-panel__content">
      <h2
        class="cds-aichat--confirm-panel__title"
        .textContent=${this.panelTitle}></h2>
      <p
        class="cds-aichat--confirm-panel__message"
        .textContent=${this.message}></p>
    </div>`;
  }
}

defineCustomElement(ConfirmationBody);

declare global {
  interface HTMLElementTagNameMap {
    'cds-aichat-confirmation-body': ConfirmationBody;
  }
}
