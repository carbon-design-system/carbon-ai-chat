/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { MockInstance } from 'vitest';

import { ChatInstance, ViewState, ViewType } from '../../../aiChatEntry.js';
import {
  changeView,
  contractChat,
  contractSetup,
} from '../helpers/contract/index.js';

// A 1.x host closes the chat with `changeView('launcher')`, or with an object
// that has a `launcher` key. In 2.0 neither closes it, and without type checks
// the console error is the only sign.
// @covers instance.changeView state.viewState
describe('changeView with a 1.x launcher view', () => {
  contractSetup();

  let consoleError: MockInstance;
  beforeEach(() => {
    consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
  });
  afterEach(() => {
    consoleError.mockRestore();
  });

  /** The console errors that name the 1.x view, while an open chat is asked. */
  async function errorsFor(instance: ChatInstance, view: unknown) {
    await changeView(instance, ViewType.MAIN_WINDOW);
    consoleError.mockClear();
    await changeView(instance, view as Partial<ViewState>);
    return consoleError.mock.calls.map(([text]) => String(text));
  }

  // Each message names what the host passed, or the call that closes the chat.
  it.each([
    ["the 'launcher' name", 'launcher', '"mainWindow": false'],
    [
      'an object with a launcher key',
      { launcher: true, mainWindow: false },
      '"launcher"',
    ],
  ])('logs one error for %s, and stays open', async (_title, view, named) => {
    const { instance } = await contractChat({
      messaging: { skipWelcome: true },
    });
    const errors = await errorsFor(instance, view);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain(named);
    expect(instance.getState().viewState).toEqual({ mainWindow: true });
  });

  it('logs nothing for changeView({ mainWindow: false }), which closes the chat', async () => {
    const { instance } = await contractChat({
      messaging: { skipWelcome: true },
    });
    expect(await errorsFor(instance, { mainWindow: false })).toEqual([]);
    expect(instance.getState().viewState).toEqual({ mainWindow: false });
  });
});
