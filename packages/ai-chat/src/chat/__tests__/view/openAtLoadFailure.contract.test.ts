/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { BusEventType } from '../../../aiChatEntry';
import { contractChat, contractSetup } from '../helpers/contract';

// @covers event.view:pre:change config.openChatByDefault
describe('a chat that opens by default', () => {
  contractSetup();

  it('renders, stays all closed, and logs the error when a view:pre:change handler throws at load', async () => {
    const error = new Error('handler failed at load');
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    // contractChat resolves only once the chat renders.
    const { instance } = await contractChat({
      openChatByDefault: true,
      messaging: { skipWelcome: true },
      onBeforeRender: (handed) => {
        handed.once({
          type: BusEventType.VIEW_PRE_CHANGE,
          handler: () => {
            throw error;
          },
        });
      },
    });
    expect(consoleError).toHaveBeenCalledWith(
      expect.stringContaining(`"${BusEventType.VIEW_PRE_CHANGE}"`),
      error
    );
    expect(instance.getState().viewState).toEqual({
      launcher: false,
      mainWindow: false,
    });
  });
});
