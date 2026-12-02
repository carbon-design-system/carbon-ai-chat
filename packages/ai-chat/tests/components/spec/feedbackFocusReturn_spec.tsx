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
import { MessageTypeComponent } from '../../../src/chat/components-legacy/MessageTypeComponent';
import { IntlProvider } from '../../../src/chat/providers/IntlProvider';
import { StoreProvider } from '../../../src/chat/providers/StoreProvider';
import { createIntl } from '../../../src/chat/utils/i18n';
import { makeConfigStore } from '../../test_helpers';
import { MessageResponseTypes } from '../../../src/types/messaging/Messages';

jest.mock(
  '../../../src/chat/components/helpers/MarkdownWithDefaults/MarkdownWithDefaults',
  () => ({
    MarkdownWithDefaults: ({ text }: { text: string }) => <span>{text}</span>,
  })
);

type LitHost = HTMLElement & { updateComplete: Promise<unknown> };

const intl = createIntl({ locale: 'en', messages: {} });

function renderResponseWithFeedback() {
  const fire = jest.fn().mockResolvedValue(undefined);
  const serviceManager = {
    fire,
    store: { dispatch: jest.fn() },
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
    <StoreProvider store={makeConfigStore({})}>
      <IntlProvider intl={intl}>
        <MessageTypeComponent
          message={message}
          originalMessage={originalMessage}
          serviceManager={serviceManager}
          requestInputFocus={jest.fn()}
          disableUserInputs={false}
          isMessageForInput={true}
          scrollElementIntoView={jest.fn()}
          showChainOfThought={false}
          hideFeedback={false}
          allowNewFeedback={true}
        />
      </IntlProvider>
    </StoreProvider>
  );
}

/**
 * Follows focus through shadow roots to the element that actually has it.
 */
function deepActiveElement(): Element | null {
  let active: Element | null = document.activeElement;
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active;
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
      expect(deepActiveElement()).toBe(close);
      await act(async () => {
        fireEvent.click(close);
      });

      await waitFor(() => expect(panel.isOpen).toBe(false));
      const { button } = await getThumb(container, isPositive);
      await waitFor(() => expect(deepActiveElement()).toBe(button));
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
      expect(deepActiveElement()).toBe(submit);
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
      await waitFor(() => expect(deepActiveElement()).toBe(group));
    }
  );
});
