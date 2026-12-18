/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/* eslint-disable */
import React, { useState, useRef } from 'react';

import ChatShell from '../../../react/chat-shell';
import ChatHeader from '../../../react/chat-header';
import TruncatedText from '../../../react/truncated-text';
import {
  Button,
  ContentSwitcher,
  IconButton,
  OverflowMenu,
  OverflowMenuItem,
  Switch,
  AILabel,
  AILabelContent,
} from '@carbon/react';
import { Close, Restart, Menu, ChevronLeft } from '@carbon/icons-react';
import './story-styles.scss';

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
  title || name ? (
    <TruncatedText
      slot="title"
      lines={1}
      type="tooltip"
      align="bottom-start"
      value={[title, name].filter(Boolean).join(' ')}>
      {title} <strong>{name}</strong>
    </TruncatedText>
  ) : null;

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
        "Title text. This Storybook-only control fills the title slot with a `TruncatedText`. `slot='title'`",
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
        back: (
          <div slot="navigation">
            <IconButton
              size="md"
              kind="ghost"
              align="bottom-start"
              enterDelayMs={0}
              leaveDelayMs={0}
              onClick={() => console.log('Back clicked')}
              label="Back">
              <ChevronLeft />
            </IconButton>
          </div>
        ),
        overflow: (
          <div slot="navigation">
            <OverflowMenu size="md" renderIcon={Menu} iconDescription="Menu">
              {sampleOverflowItems.map((item) => (
                <OverflowMenuItem
                  key={item.text}
                  itemText={item.text}
                  onClick={item.onClick}
                />
              ))}
            </OverflowMenu>
          </div>
        ),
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
        'content switcher': (
          <div slot="fixed-actions">
            <ContentSwitcher
              onChange={(e) => console.log(e)}
              selectionMode="automatic"
              selectedIndex={0}
              size="sm">
              <Switch name="one" text="Code" />
              <Switch name="two" text="Preview" />
            </ContentSwitcher>
          </div>
        ),
        'custom button': (
          <div slot="fixed-actions">
            <Button
              onClick={() => console.log('Custom button clicked')}
              size="md">
              Custom
            </Button>
          </div>
        ),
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
    return (
      <ChatShell>
        <ChatHeader slot="header" actions={actions}>
          {args.navigation}
          {renderTitle(args.title, args.name)}
          {args.fixedActions}
          {args.aiLabel && (
            <div slot="decorator">
              <AILabel size="2xs" autoalign alignment="bottom">
                <AILabelContent>
                  <h4 className="margin-bottom-05">Powered by IBM watsonx</h4>
                  <div>
                    IBM watsonx is powered by the latest AI models to
                    intelligently process conversations and provide help
                    whenever and wherever you may need it.
                  </div>
                </AILabelContent>
              </AILabel>
            </div>
          )}
        </ChatHeader>
        <div slot="messages" className="messages slot-sample">
          Messages
        </div>
        <div slot="input" className="input slot-sample">
          Input
        </div>
      </ChatShell>
    );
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
    return (
      <ChatShell>
        <ChatHeader slot="header" actions={actions}>
          {args.navigation}
          {renderTitle(args.title, args.name)}
          {args.fixedActions}
          {args.aiLabel && (
            <div slot="decorator">
              <AILabel size="2xs" autoalign alignment="bottom">
                <AILabelContent>
                  <h4 className="margin-bottom-05">Powered by IBM watsonx</h4>
                  <div>
                    IBM watsonx is powered by the latest AI models to
                    intelligently process conversations and provide help
                    whenever and wherever you may need it.
                  </div>
                </AILabelContent>
              </AILabel>
            </div>
          )}
        </ChatHeader>
        <div slot="messages" className="messages slot-sample">
          Messages
        </div>
        <div slot="input" className="input slot-sample">
          Input
        </div>
      </ChatShell>
    );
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
    const headerRef = useRef(null);
    const actions = args.showActions ? sampleActions : [];

    const handleRequestFocus = () => {
      if (headerRef.current) {
        const success = headerRef.current.requestFocus();
        console.log('Focus request:', success ? 'successful' : 'failed');
      }
    };

    return (
      <div>
        <Button onClick={handleRequestFocus} style={{ marginBottom: '16px' }}>
          Request Focus on Header
        </Button>
        <ChatShell>
          <ChatHeader
            ref={headerRef}
            slot="header"
            actions={actions}
            overflow={args.overflow}>
            {args.navigation}
            {renderTitle(args.title, args.name)}
            {args.fixedActions}
            {args.aiLabel && (
              <div slot="decorator">
                <AILabel size="2xs" autoalign alignment="bottom">
                  <div slot="body-text">
                    <h4 className="margin-bottom-05">Powered by IBM watsonx</h4>
                    <div>
                      IBM watsonx is powered by the latest AI models to
                      intelligently process conversations and provide help
                      whenever and wherever you may need it.
                    </div>
                  </div>
                </AILabel>
              </div>
            )}
          </ChatHeader>
          <div slot="messages" className="messages slot-sample">
            Messages
          </div>
          <div slot="input" className="input slot-sample">
            Input
          </div>
        </ChatShell>
      </div>
    );
  },
};
