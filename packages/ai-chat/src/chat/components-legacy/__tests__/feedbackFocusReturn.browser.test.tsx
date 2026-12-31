/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import MessageResponseFooter from '../MessageResponseFooter';
import { createIntl } from '../../../sdk/utils/i18n';
import { makeConfigStore, TestChatContext } from '../../__tests__/helpers/chat';
import { deepActive } from '../../__tests__/helpers/browserPanels';
import { MessageResponseTypes } from '../../../types/messaging/Messages';

type LitHost = HTMLElement & { updateComplete: Promise<unknown> };

const intl = createIntl({ locale: 'en', messages: {} });

function renderResponseWithFeedback() {
  // The stub stops this test from proving what the feedback events carry or how
  // the feedback is saved. Focus needs neither.
  const serviceManager = {
    fire: vi.fn().mockResolvedValue(undefined),
    store: makeConfigStore({}),
    intl,
    messageCoordinator: { mergeMessageHistory: vi.fn() },
  } as any;
  const originalMessage = {
    id: 'response-id',
    output: { generic: [] },
  } as any;
  const message = {
    item: {
      response_type: MessageResponseTypes.TEXT,
      text: 'A response to rate.',
      message_item_options: { feedback: { id: 'feedback-id', is_on: true } },
    },
    fullMessageID: 'response-id',
    ui_state: { id: 'local-id' },
  } as any;

  return render(
    <TestChatContext serviceManager={serviceManager}>
      <MessageResponseFooter
        message={message}
        originalMessage={originalMessage}
        serviceManager={serviceManager}
        scrollElementIntoView={vi.fn()}
        hideFeedback={false}
        allowNewFeedback={true}
      />
    </TestChatContext>
  );
}

async function innerButton(host: LitHost): Promise<HTMLButtonElement> {
  await host.updateComplete;
  return host.shadowRoot!.querySelector('button') as HTMLButtonElement;
}

async function getThumb(container: HTMLElement, isPositive: boolean) {
  const buttons = container.querySelector(
    'cds-aichat-feedback-buttons'
  ) as LitHost;
  await buttons.updateComplete;
  const host = buttons.shadowRoot!.querySelector(
    `.cds-aichat--feedback-buttons-${isPositive ? 'positive' : 'negative'}`
  ) as LitHost;
  return { buttons, button: await innerButton(host) };
}

async function getPanel(container: HTMLElement, isPositive: boolean) {
  const panel = container.querySelector(
    `.cds-aichat--feedback-details-${isPositive ? 'positive' : 'negative'}`
  ) as LitHost & { isOpen: boolean };
  await panel.updateComplete;
  return panel;
}

/**
 * Opens the details panel from a thumb, then moves focus into the panel the
 * way a keyboard user does.
 */
async function openPanel(container: HTMLElement, isPositive: boolean) {
  const { button } = await getThumb(container, isPositive);
  button.focus();
  await act(async () => {
    fireEvent.click(button);
  });
  const panel = await getPanel(container, isPositive);
  await waitFor(() => expect(panel.isOpen).toBe(true));
  return panel;
}

describe('feedback details panel focus', () => {
  it.each([true, false])(
    'returns focus to the thumb that opened the panel after Close (positive=%s)',
    async (isPositive) => {
      const { container } = renderResponseWithFeedback();
      const panel = await openPanel(container, isPositive);

      const close = await innerButton(
        panel.shadowRoot!.querySelector('cds-icon-button') as LitHost
      );
      close.focus();
      expect(deepActive()).toBe(close);
      await act(async () => {
        fireEvent.click(close);
      });

      await waitFor(() => expect(panel.isOpen).toBe(false));
      const { button } = await getThumb(container, isPositive);
      await waitFor(() => expect(deepActive()).toBe(button));
    }
  );

  it.each([true, false])(
    'keeps focus on the feedback buttons after Submit (positive=%s)',
    async (isPositive) => {
      const { container } = renderResponseWithFeedback();
      const panel = await openPanel(container, isPositive);

      const submit = await innerButton(
        panel.shadowRoot!.querySelector('cds-button') as LitHost
      );
      submit.focus();
      expect(deepActive()).toBe(submit);
      await act(async () => {
        fireEvent.click(submit);
      });

      await waitFor(() => expect(panel.isOpen).toBe(false));
      const { buttons, button } = await getThumb(container, isPositive);
      // Submitting disables both thumbs, so focus lands on the group that
      // holds them instead of falling back to the page.
      expect(button.disabled).toBe(true);
      const group = buttons.shadowRoot!.querySelector(
        '.cds-aichat--feedback-buttons'
      );
      await waitFor(() => expect(deepActive()).toBe(group));
    }
  );
});
