/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { waitFor } from '@testing-library/react';

import { PageObjectId } from '../../../aiChatEntry';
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
import { isVisible } from '../helpers/browserPanels';

function launcher(): HTMLElement {
  return getByTestId(PageObjectId.LAUNCHER);
}

// Where real focus lands; the contract test beside this file pins the rule.
describe('launcher focus in a browser', () => {
  contractSetup();

  it('leaves focus on the host page at startup when a view handler takes a timer turn', async () => {
    const button = focusHostButton();
    // A timer turn, as awaited work in a host's handler takes.
    const handler = vi.fn(
      () => new Promise<void>((done) => setTimeout(done, 0))
    );
    // The mount resolves on onAfterRender, which startup calls after it
    // shows the launcher and completes the initial view change.
    await contractChat({
      messaging: { skipWelcome: true },
      onViewPreChange: handler,
    });
    // The titled starting state: the handler ran, and the launcher shows.
    expect(handler).toHaveBeenCalledTimes(1);
    expect(isVisible(launcher())).toBe(true);
    expect(deepActiveElement()).toBe(button);
  });

  // Positive control for the case above: the launcher can take focus here.
  it('moves focus to the launcher when the window closes beside a launcher that stayed shown', async () => {
    const { instance } = await contractCustomElementChat({
      messaging: { skipWelcome: true },
    });
    await changeView(instance, { launcher: true, mainWindow: true });
    await waitFor(() => expect(focusIsInInput()).toBe(true));
    await changeView(instance, { mainWindow: false });
    await waitFor(() =>
      expect(isShownWithin(deepActiveElement(), launcher())).toBe(true)
    );
  });
});
