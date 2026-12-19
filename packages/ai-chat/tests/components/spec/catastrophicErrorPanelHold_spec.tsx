/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React from 'react';
import { act, render } from '@testing-library/react';
import CatastrophicErrorPanel from '../../../src/chat/components/panels/CatastrophicErrorPanel';
import { ChatContext } from '../../../src/chat/contexts/ChatContext';
import {
  createTestViewState,
  makeConfigStore,
  setupAfterEach,
  setupBeforeEach,
} from '../../test_helpers';

describe('error panel startup hold', () => {
  beforeEach(() => {
    setupBeforeEach();
    jest.useFakeTimers();
  });
  afterEach(() => {
    setupAfterEach();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  // Without a Lit view state the native body never renders, so it never
  // reports. Startup must still reach `onAfterRender`.
  it('lets startup go on, with a logged error, when the body never reports', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    const viewState = createTestViewState({ store: makeConfigStore({}) });
    render(
      <ChatContext.Provider value={viewState}>
        <CatastrophicErrorPanel onRestart={() => {}} />
      </ChatContext.Provider>
    );
    const ready = jest.fn();
    viewState.whenInitialReactCommitReady(ready);
    await act(async () => {
      await Promise.resolve();
    });
    expect(ready).not.toHaveBeenCalled();

    await act(async () => {
      jest.advanceTimersByTime(5000);
      await Promise.resolve();
    });

    expect(ready).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining('did not report its content')
    );
  });
});
