// @vitest-environment jsdom
// happy-dom 21 does not retarget event.target out of shadow roots, which the chat's React handlers need to open the panel.
/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act, waitFor } from '@testing-library/react';

import { ButtonItemType, MessageResponseTypes } from '../../../aiChatEntry';
import {
  allByRole,
  byRole,
  click,
  contractChat,
  contractSetup,
  pause,
  responseOf,
} from '../helpers/contract';

const TITLE = 'Order details';
const OPENER = 'Open order details';
const ACTION = 'Track the order';
const BACK = 'Return from the panel';

// @covers response-type.button
describe('Escape in a panel a message opens', () => {
  contractSetup();

  /** Opens the panel from its message and returns the button in its footer. */
  async function openFromMessage(showHeader: boolean): Promise<HTMLElement> {
    const { instance } = await contractChat({
      openChatByDefault: true,
      messaging: { skipWelcome: true },
      strings: { general_returnToAssistant: BACK },
    });
    await act(() =>
      instance.messaging.addMessage(
        responseOf('panel-message', [
          {
            response_type: MessageResponseTypes.BUTTON,
            button_type: ButtonItemType.SHOW_PANEL,
            label: OPENER,
            panel: {
              title: TITLE,
              show_header: showHeader,
              body: [],
              footer: [
                {
                  response_type: MessageResponseTypes.BUTTON,
                  button_type: ButtonItemType.CUSTOM_EVENT,
                  label: ACTION,
                },
              ],
            },
          },
        ])
      )
    );
    await waitFor(() => expect(allByRole('button', OPENER)).toHaveLength(1));
    await click(byRole('button', OPENER));
    await waitFor(() => expect(allByRole('dialog', TITLE)).toHaveLength(1));
    await waitFor(() => expect(allByRole('button', ACTION)).toHaveLength(1));
    return byRole('button', ACTION);
  }

  async function pressEscape(target: HTMLElement) {
    await act(async () => {
      target.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Escape',
          bubbles: true,
          composed: true,
          cancelable: true,
        })
      );
    });
  }

  it('closes a panel with show_header false, once its content lets the key through', async () => {
    const action = await openFromMessage(false);
    // The title isn't drawn, but it names the dialog, and nothing goes back.
    expect(allByRole('button', BACK)).toHaveLength(0);

    // Content in the panel handled this Escape, so the panel stays open.
    action.addEventListener('keydown', (event) => event.preventDefault(), {
      once: true,
    });
    await pressEscape(action);
    await pause();
    expect(allByRole('dialog', TITLE)).toHaveLength(1);

    await pressEscape(action);
    await waitFor(() => expect(allByRole('dialog', TITLE)).toHaveLength(0));
  });

  it('leaves a panel with a header open', async () => {
    const action = await openFromMessage(true);
    expect(allByRole('button', BACK)).toHaveLength(1);
    await pressEscape(action);
    await pause();
    expect(allByRole('dialog', TITLE)).toHaveLength(1);
  });
});
