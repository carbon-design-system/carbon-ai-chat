/**
 * @license
 *
 * Copyright IBM Corp. 2025, 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/* eslint-disable */
import React from 'react';
import MessagesShell from '../../../react/messages-shell';
import MessageItemShell from '../../../react/message-item-shell';
import { action } from 'storybook/actions';
import { manifestEventArgTypes } from '../../../../.storybook-react/manifest-event-arg-types.js';
import './story-styles.scss';
import { placeholderMessages, storyClass } from './story-data';
import {
  Default as DefaultWC,
  NoContent as NoContentWC,
  KeyboardNavigation as KeyboardNavigationWC,
} from './messages-shell.stories';

export default {
  title: 'Preview/Messages shell',
  component: MessagesShell,
};

export const Default = {
  argTypes: {
    ...(() => {
      const { '@cds-aichat-messages-shell-scroll': _, ...rest } =
        DefaultWC.argTypes;
      return rest;
    })(),
    ...manifestEventArgTypes(MessagesShell),
  },
  args: {
    ...DefaultWC.args,
  },
  render: ({
    topHandleLabel,
    bottomHandleLabel,
    scrollDownButtonLabel,
    announcements,
  }) => (
    <div className={`${storyClass}-container`}>
      <MessagesShell
        topHandleLabel={topHandleLabel}
        bottomHandleLabel={bottomHandleLabel}
        scrollDownButtonLabel={scrollDownButtonLabel}
        announcements={announcements}
        onMessagesShellScroll={(e) => action('scroll')(e.detail)}>
        <div slot="notifications" className={`${storyClass}-notification`}>
          Notification slot — e.g. human-agent banner
        </div>
        {placeholderMessages.map((msg, index) => (
          <div
            key={msg.text}
            id={`msg-${index}`}
            data-message-id={`msg-${index}`}
            {...(msg.type === 'user' ? { 'data-aichat-pinnable': '' } : {})}
            className={`${storyClass}-message ${storyClass}-message--${msg.type}`}>
            {msg.text}
          </div>
        ))}
        <div slot="processing" className={`${storyClass}-processing`}>
          Processing slot (typing indicator goes here)
        </div>
        <div slot="error" className={`${storyClass}-error`}>
          Error slot — e.g. send failure
        </div>
      </MessagesShell>
    </div>
  ),
};

export const NoContent = {
  argTypes: {
    ...Default.argTypes,
  },
  args: {
    ...NoContentWC.args,
  },
  render: ({ topHandleLabel, bottomHandleLabel, announcements }) => (
    <div className={`${storyClass}-container`}>
      <MessagesShell
        topHandleLabel={topHandleLabel}
        bottomHandleLabel={bottomHandleLabel}
        announcements={announcements}
      />
    </div>
  ),
};

/**
 * Rows take focus through the arrow keys. Tab to a scroll handle and press
 * Enter, or press the button below, to move focus into the list. Escape fires
 * `onMessagesShellExit`.
 */
export const KeyboardNavigation = {
  argTypes: {
    ...(() => {
      const { '@cds-aichat-messages-shell-exit': _, ...rest } =
        KeyboardNavigationWC.argTypes;
      return rest;
    })(),
    ...manifestEventArgTypes(MessagesShell),
  },
  args: { ...KeyboardNavigationWC.args },
  render: ({ topHandleLabel, bottomHandleLabel, announcements }) => {
    const ref = React.useRef(null);
    return (
      <>
        <button
          type="button"
          onClick={() => ref.current?.focusFirstItemOfLastMessage()}>
          Focus the last message
        </button>
        <div className={`${storyClass}-container`}>
          <MessagesShell
            ref={ref}
            topHandleLabel={topHandleLabel}
            bottomHandleLabel={bottomHandleLabel}
            announcements={announcements}
            onMessagesShellExit={() => action('exit')()}>
            {placeholderMessages.map((msg, index) => (
              <MessageItemShell
                key={msg.text}
                id={`msg-${index}`}
                data-message-id={`msg-${index}`}
                rowType={msg.type === 'user' ? 'request' : 'response'}
                focusHandleLabel={
                  msg.type === 'user' ? 'You said' : 'Assistant said'
                }>
                {msg.text}
              </MessageItemShell>
            ))}
          </MessagesShell>
        </div>
      </>
    );
  },
};

export const MessagesShellEvents = {
  tags: ['!dev'],
  parameters: { chromatic: { disable: true } },
  argTypes: { ...manifestEventArgTypes(MessagesShell) },
};
