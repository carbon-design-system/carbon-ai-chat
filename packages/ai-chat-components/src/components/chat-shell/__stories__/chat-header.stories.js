/**
 * @license
 *
 * Copyright IBM Corp. 2025, 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import '../../aichat-shell/index.js';

import '@carbon/web-components/es/components/ai-label/index.js';
import '@carbon/web-components/es/components/button/index.js';
import '@carbon/web-components/es/components/content-switcher/index.js';
import { html } from 'lit';
import { ref, createRef } from 'lit/directives/ref.js';
import { iconLoader } from '@carbon/web-components/es/globals/internal/icon-loader.js';
import Close from '@carbon/icons/es/close/16.js';
import Restart from '@carbon/icons/es/restart/16.js';
import Menu16 from '@carbon/icons/es/menu/16.js';
import ChevronLeft from '@carbon/icons/es/chevron--left/16.js';
import {
  activateOverflowMenuItem,
  stopMenuClickPropagation,
} from '../../../globals/utils/menu-item-activation.js';
import styles from './story-styles.scss?lit';

const sampleActions = [
  {
    text: 'Restart conversation',
    icon: Restart,
    onClick: () => console.log('Restart clicked'),
  },
  {
    text: 'Close chat',
    icon: Close,
    onClick: () => console.log('Close clicked'),
    fixed: true,
  },
];

const sampleOverflowItems = [
  {
    text: 'Settings',
    onClick: () => console.log('Settings clicked'),
  },
  {
    text: 'Help',
    onClick: () => console.log('Help clicked'),
  },
  {
    text: 'About',
    onClick: () => console.log('About clicked'),
  },
];

/**
 * The title slot's recommended content: one line, with the whole text in a
 * tooltip when it's cut off.
 */
const renderTitle = (title, name) =>
  title || name
    ? html`<cds-aichat-truncated-text
        slot="title"
        lines="1"
        type="tooltip"
        align="bottom-start"
        value=${[title, name].filter(Boolean).join(' ')}
        >${title} <strong>${name}</strong></cds-aichat-truncated-text
      >`
    : '';

export default {
  title: 'Preview/Chat shell/Header',
  args: {
    title: 'title',
    name: 'name',
    navigation: 'none',
  },
  argTypes: {
    title: {
      control: 'text',
      table: { category: 'slot' },
      description:
        "Title text. This Storybook-only control fills the title slot with a `cds-aichat-truncated-text`. `slot='title'`",
    },
    name: {
      control: 'text',
      table: { category: 'slot' },
      description:
        "Name text shown after the title. This Storybook-only control fills the title slot. `slot='title'`",
    },
    navigation: {
      control: 'select',
      options: ['back', 'overflow', 'none'],
      mapping: {
        back: html`<div slot="navigation">
          <cds-icon-button
            kind="ghost"
            size="md"
            align="bottom-start"
            enter-delay-ms="0"
            leave-delay-ms="0"
            @click=${() => console.log('Back clicked')}>
            ${iconLoader(ChevronLeft, { slot: 'icon' })}
            <span slot="tooltip-content">Back</span>
          </cds-icon-button>
        </div>`,
        overflow: html`<div slot="navigation">
          <cds-overflow-menu
            autoalign
            align="bottom-start"
            menu-alignment="bottom-start"
            enter-delay-ms="0"
            leave-delay-ms="0">
            ${iconLoader(Menu16, { slot: 'icon' })}
            <span slot="tooltip-content">Menu</span>
            <cds-menu @click=${stopMenuClickPropagation}>
              ${sampleOverflowItems.map(
                (item) =>
                  html`<cds-menu-item
                    label=${item.text}
                    @click=${() =>
                      activateOverflowMenuItem(item)}></cds-menu-item>`
              )}
            </cds-menu>
          </cds-overflow-menu>
        </div>`,
        none: undefined,
      },
      table: { category: 'slot' },
      description:
        "Navigation controls, such as a back button or an overflow menu. `slot='navigation'`",
    },
    fixedActions: {
      control: 'select',
      options: ['content switcher', 'custom button', 'none'],
      mapping: {
        'content switcher': html` <div slot="fixed-actions">
          <cds-content-switcher
            @cds-content-switcher-selected=${(e) => console.log(e)}
            selection-mode="automatic"
            selected-index="0"
            size="sm">
            <cds-content-switcher-item value="code" name="one">
              Code
            </cds-content-switcher-item>
            <cds-content-switcher-item value="preview" name="two">
              Preview
            </cds-content-switcher-item>
          </cds-content-switcher>
        </div>`,
        'custom button': html` <div slot="fixed-actions">
          <cds-button
            @click=${() => console.log('Custom button clicked')}
            size="md"
            >Custom</cds-button
          >
        </div>`,
        none: undefined,
      },
      table: { category: 'slot' },
      description:
        "Fixed actions slot for chat header component. `slot='fixed-actions'`",
    },
    aiLabel: {
      table: { category: 'slot' },
      control: 'boolean',
      description:
        "AI Label slot in the chat header component `slot='decorator'`",
    },
  },
};

export const Default = {
  args: {
    showActions: true,
    fixedActions: 'none',
    aiLabel: false,
  },
  argTypes: {
    showActions: {
      control: 'boolean',
      description: 'Show or hide action buttons',
    },
  },
  render: (args) => {
    const actions = args.showActions ? sampleActions : [];
    return html`
      <style>
        ${styles}
      </style>
      <cds-aichat-shell>
        <cds-aichat-chat-header slot="header" .actions=${actions}>
          ${args.navigation} ${renderTitle(args.title, args.name)}
          ${args.fixedActions}
          ${
            args.aiLabel
              ? html` <cds-ai-label
                  size="2xs"
                  autoalign
                  alignment="bottom"
                  slot="decorator">
                  <div slot="body-text">
                    <h4 class="margin-bottom-05">Powered by IBM watsonx</h4>
                    <div>
                      IBM watsonx is powered by the latest AI models to
                      intelligently process conversations and provide help
                      whenever and wherever you may need it.
                    </div>
                  </div>
                </cds-ai-label>`
              : ''
          }
        </cds-aichat-chat-header>
        <div slot="messages" class="messages slot-sample">Messages</div>
        <div slot="input" class="input slot-sample">Input</div>
      </cds-aichat-shell>
    `;
  },
};

export const WithOverflowNavigation = {
  args: {
    navigation: 'overflow',
    showActions: true,
    fixedActions: 'none',
    aiLabel: false,
  },
  argTypes: {
    showActions: {
      control: 'boolean',
      description: 'Show or hide action buttons',
    },
  },
  render: (args) => {
    const actions = args.showActions ? sampleActions : [];
    return html`
      <style>
        ${styles}
      </style>
      <cds-aichat-shell>
        <cds-aichat-chat-header slot="header" .actions=${actions}>
          ${args.navigation} ${renderTitle(args.title, args.name)}
          ${args.fixedActions}
          ${
            args.aiLabel
              ? html` <cds-ai-label
                  size="2xs"
                  autoalign
                  alignment="bottom"
                  slot="decorator">
                  <div slot="body-text">
                    <h4 class="margin-bottom-05">Powered by IBM watsonx</h4>
                    <div>
                      IBM watsonx is powered by the latest AI models to
                      intelligently process conversations and provide help
                      whenever and wherever you may need it.
                    </div>
                  </div>
                </cds-ai-label>`
              : ''
          }
        </cds-aichat-chat-header>
        <div slot="messages" class="messages slot-sample">Messages</div>
        <div slot="input" class="input slot-sample">Input</div>
      </cds-aichat-shell>
    `;
  },
};

export const WithFocusManagement = {
  args: {
    navigation: 'back',
    showActions: true,
    overflow: false,
    fixedActions: 'none',
    aiLabel: false,
  },
  render: (args) => {
    const headerRef = createRef();
    const actions = args.showActions ? sampleActions : [];

    const handleRequestFocus = () => {
      if (headerRef.value) {
        const success = headerRef.value.requestFocus();
        console.log('Focus request:', success ? 'successful' : 'failed');
      }
    };

    return html`
      <style>
        ${styles}
      </style>
      <div>
        <cds-button @click=${handleRequestFocus} style="margin-bottom: 16px;">
          Request Focus on Header
        </cds-button>
        <cds-aichat-shell>
          <cds-aichat-chat-header
            ${ref(headerRef)}
            slot="header"
            .actions=${actions}
            ?overflow=${args.overflow}>
            ${args.navigation} ${renderTitle(args.title, args.name)}
            ${args.fixedActions}
            ${
              args.aiLabel
                ? html` <cds-ai-label
                    size="2xs"
                    autoalign
                    alignment="bottom"
                    slot="decorator">
                    <div slot="body-text">
                      <h4 class="margin-bottom-05">Powered by IBM watsonx</h4>
                      <div>
                        IBM watsonx is powered by the latest AI models to
                        intelligently process conversations and provide help
                        whenever and wherever you may need it.
                      </div>
                    </div>
                  </cds-ai-label>`
                : ''
            }
          </cds-aichat-chat-header>
          <div slot="messages" class="messages slot-sample">Messages</div>
          <div slot="input" class="input slot-sample">Input</div>
        </cds-aichat-shell>
      </div>
    `;
  },
};
