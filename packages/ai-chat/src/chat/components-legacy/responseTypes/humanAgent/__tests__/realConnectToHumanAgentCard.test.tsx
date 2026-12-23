/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import { RealConnectToHumanAgent } from '../RealConnectToHumanAgent';
import { TestChatContext } from '../../../../__tests__/helpers/context';
import { makeConfigStore } from '../../../../__tests__/helpers/store';
import { MessageResponseTypes } from '../../../../../types/messaging/Messages';

function renderCard(requestFocus = vi.fn()) {
  const startChat = vi.fn(() => Promise.resolve());
  const serviceManager = {
    store: makeConfigStore({
      strings: {
        agent_chatTitle: 'Talk to a person',
        agent_startChat: 'Request a person',
      },
    }),
    humanAgentService: { startChat },
  } as any;
  const localMessage = {
    item: {
      response_type: MessageResponseTypes.CONNECT_TO_HUMAN_AGENT,
      agent_available: { message: 'Someone can help.' },
    },
    ui_state: { id: 'connect' },
    fullMessageID: 'response',
  } as any;
  const view = render(
    <TestChatContext serviceManager={serviceManager}>
      <RealConnectToHumanAgent
        serviceManager={serviceManager}
        localMessage={localMessage}
        originalMessage={{ id: 'response', output: { generic: [] } } as any}
        disableUserInputs={false}
        requestFocus={requestFocus}
        humanAgent={
          {
            availability: undefined,
            isConnecting: false,
            isSuspended: false,
          } as any
        }
        agentDisplayState={{ isConnectingOrConnected: false } as any}
      />
    </TestChatContext>
  );
  return { ...view, startChat, requestFocus };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('RealConnectToHumanAgent on Carbon card', () => {
  it('draws the title, text, and request button in Carbon card parts', () => {
    const { container } = renderCard();
    const card = container.querySelector('cds-card');
    expect(
      card.querySelector('cds-card-header cds-card-title')
    ).toHaveTextContent('Talk to a person');
    expect(card.querySelector('cds-card-body')).toHaveTextContent(
      'Someone can help.'
    );
    const button = card.querySelector(
      'cds-card-footer > .cds-aichat--card-footer-buttons > cds-button'
    );
    expect(button).toHaveTextContent('Request a person');
    // The button keeps Carbon's default primary kind, at md.
    expect(button).toHaveProperty('kind', 'primary');
    expect(button).toHaveProperty('size', 'md');
    expect(card.querySelector('cds-card-action')).toBeNull();
    // The RTL flip rule is `.cds-aichat--direction-has-reversible-svg svg`.
    expect(
      card.querySelector('.cds-aichat--direction-has-reversible-svg svg')
    ).not.toBeNull();
  });

  it('asks for focus once after a request, as in 1.x', () => {
    const { container, startChat, requestFocus } = renderCard();
    fireEvent.click(
      container.querySelector(
        'cds-card-footer > .cds-aichat--card-footer-buttons > cds-button'
      )
    );
    expect(startChat).toHaveBeenCalledTimes(1);
    expect(requestFocus).not.toHaveBeenCalled();
    act(() => {
      vi.runAllTimers();
    });
    expect(requestFocus).toHaveBeenCalledTimes(1);
  });
});
