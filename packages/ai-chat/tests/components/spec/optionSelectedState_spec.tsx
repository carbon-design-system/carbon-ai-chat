/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React from 'react';
import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { OptionComponent } from '../../../src/chat/components/responseTypes/options/OptionComponent';
import { StoreProvider } from '../../../src/chat/providers/StoreProvider';
import { makeConfigStore } from '../../test_helpers';
import {
  MessageResponseTypes,
  OptionItemPreference,
} from '../../../src/types/messaging/Messages';

jest.mock('../../../src/chat/components/helpers/TextBlock/TextBlock', () => ({
  TextBlock: ({ title }: any) => <span>{title}</span>,
}));

type ButtonHost = HTMLElement & { updateComplete: Promise<unknown> };

function renderChoices(silent: boolean) {
  const sendWithCatch = jest.fn();
  const serviceManager = {
    namespace: { suffix: '' },
    actions: { sendWithCatch },
  } as any;
  const localMessage = {
    item: {
      response_type: MessageResponseTypes.OPTION,
      title: 'Continue?',
      preference: OptionItemPreference.BUTTON,
      options: [
        { label: 'Yes', value: { input: { text: 'yes' } }, silent },
        { label: 'No', value: { input: { text: 'no' } }, silent },
      ],
    },
    fullMessageID: 'response-id',
    ui_state: { id: 'local-id' },
  } as any;

  const renderComponent = (disableUserInputs: boolean) => (
    <StoreProvider store={makeConfigStore({})}>
      <OptionComponent
        localMessage={localMessage}
        originalMessage={{ id: 'response-id' } as any}
        disableUserInputs={disableUserInputs}
        requestInputFocus={jest.fn()}
        serviceManager={serviceManager}
      />
    </StoreProvider>
  );
  const view = render(renderComponent(false));
  return { ...view, localMessage, renderComponent, sendWithCatch };
}

/** The host and the button inside it that a role query finds by this name. */
async function optionButton(
  container: HTMLElement,
  name: string
): Promise<{ host: ButtonHost; button: HTMLElement }> {
  const hosts = Array.from(
    container.querySelectorAll<ButtonHost>('cds-aichat-button')
  );
  await Promise.all(hosts.map((host) => host.updateComplete));
  for (const host of hosts) {
    const button = within(
      host.shadowRoot as unknown as HTMLElement
    ).queryByRole('button');
    if (button && host.textContent.trim() === name) {
      return { host, button };
    }
  }
  throw new Error(`No option button named ${name}`);
}

// A silent choice adds no "You said" message, so the chosen button is the
// only record of the choice. A choice made while the list is still the latest
// message leaves the button enabled; a later message disables the list.
describe('option list selected state', () => {
  it.each([
    [true, false],
    [true, true],
    [false, false],
    [false, true],
  ])(
    'keeps a chosen option (silent=%s, inputs disabled=%s) in the accessibility tree as pressed and unavailable',
    async (silent, disableUserInputs) => {
      const {
        container,
        localMessage,
        renderComponent,
        rerender,
        sendWithCatch,
      } = renderChoices(silent);
      let yes = await optionButton(container, 'Yes');
      expect(yes.button).not.toHaveAttribute('aria-pressed');
      expect(yes.button).not.toHaveAttribute('aria-disabled');

      fireEvent.click(yes.host);
      expect(sendWithCatch).toHaveBeenCalledTimes(1);
      localMessage.ui_state.optionSelected = sendWithCatch.mock.calls[0][0];
      rerender(renderComponent(disableUserInputs));

      yes = await optionButton(container, 'Yes');
      await waitFor(() =>
        expect(yes.button).toHaveAttribute('aria-pressed', 'true')
      );
      expect(yes.button).toHaveAttribute('aria-disabled', 'true');
      expect(
        within(yes.host.shadowRoot as unknown as HTMLElement).getByRole(
          'button',
          { name: 'Yes', pressed: true }
        )
      ).toBe(yes.button);
      expect(yes.host).not.toHaveAttribute('inert');
      expect(yes.host.tabIndex).toBe(-1);

      const no = await optionButton(container, 'No');
      expect(no.button).not.toHaveAttribute('aria-pressed');
      expect(no.button).not.toHaveAttribute('aria-disabled');

      fireEvent.click(yes.host);
      expect(sendWithCatch).toHaveBeenCalledTimes(1);
    }
  );
});
