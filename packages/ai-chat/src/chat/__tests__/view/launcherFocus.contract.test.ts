/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { waitFor } from '@testing-library/react';

import {
  BusEventType,
  ChatContainerProps,
  PageObjectId,
} from '../../../aiChatEntry';
import {
  changeView,
  contractChat,
  contractCustomElementChat,
  contractSetup,
  deepActiveElement,
  focusHostButton,
  focusIsInInput,
  getByTestId,
  isShownWithin,
} from '../helpers/contract';

/** A host's view handler that takes one timer turn, as awaited work does. */
function takeTimerTurn(): Promise<void> {
  return new Promise((done) => setTimeout(done, 0));
}

const VIEW_HANDLERS: [
  string,
  (handler: () => Promise<void>) => Partial<ChatContainerProps>,
][] = [
  ['the onViewPreChange prop', (handler) => ({ onViewPreChange: handler })],
  ['the onViewChange prop', (handler) => ({ onViewChange: handler })],
  [
    'a view:pre:change listener',
    (handler) => ({
      onBeforeRender: (instance) => {
        instance.on({ type: BusEventType.VIEW_PRE_CHANGE, handler });
      },
    }),
  ],
  [
    'a view:change listener',
    (handler) => ({
      onBeforeRender: (instance) => {
        instance.on({ type: BusEventType.VIEW_CHANGE, handler });
      },
    }),
  ],
];

function focusIsInLauncher(): boolean {
  return isShownWithin(deepActiveElement(), getByTestId(PageObjectId.LAUNCHER));
}

// @covers react.ChatContainer.onViewPreChange react.ChatContainer.onViewChange
// @covers event.view:pre:change event.view:change
// @covers state.viewState.launcher instance.changeView
describe('launcher focus', () => {
  contractSetup();

  it.each(VIEW_HANDLERS)(
    'leaves focus on the host page at startup when %s takes a timer turn',
    async (_name, props) => {
      const button = focusHostButton();
      const handler = vi.fn(takeTimerTurn);
      // The mount resolves on onAfterRender, which startup calls after it
      // shows the launcher and completes the initial view change.
      const { instance } = await contractChat({
        messaging: { skipWelcome: true },
        ...props(handler),
      });
      // The titled starting state: the handler ran, and the launcher shows.
      expect(handler).toHaveBeenCalledTimes(1);
      expect(instance.getState().viewState.launcher).toBe(true);
      expect(deepActiveElement()).toBe(button);
    }
  );

  // Positive control for the cases above: the launcher can take focus here.
  it('moves focus to the launcher when the window closes beside a launcher that stayed shown', async () => {
    const { instance } = await contractCustomElementChat({
      messaging: { skipWelcome: true },
    });
    await changeView(instance, { launcher: true, mainWindow: true });
    await waitFor(() => expect(focusIsInInput()).toBe(true));
    await changeView(instance, { mainWindow: false });
    await waitFor(() => expect(focusIsInLauncher()).toBe(true));
  });
});
