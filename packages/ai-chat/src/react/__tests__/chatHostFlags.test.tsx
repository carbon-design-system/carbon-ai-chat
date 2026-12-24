/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * `Chat` tells `cds-aichat` which content React renders, and `cds-aichat`
 * passes that on to its inner container. A prop added after mount has to
 * reach the container even when nothing else about the element changes.
 */

import React from 'react';
import { act, render, waitFor } from '@testing-library/react';

import { Chat } from '../Chat.js';
import {
  createBaseConfig,
  setupAfterEach,
  setupBeforeEach,
} from '../../chat/__tests__/helpers/chat.js';

type InnerFlags = HTMLElement & {
  hostRendersCustomRequestFooter?: boolean;
  hostRendersCustomPromptLine?: boolean;
};

/** The container inside the `cds-aichat` element `Chat` rendered. */
function innerContainer(): InnerFlags | null {
  return (
    document
      .querySelector('cds-aichat')
      ?.shadowRoot?.querySelector<InnerFlags>('cds-aichat-container') ?? null
  );
}

describe('Chat host flags on cds-aichat', () => {
  beforeEach(setupBeforeEach);
  afterEach(setupAfterEach);

  it('passes renderCustomRequestFooter added after mount to the inner container', async () => {
    const config = createBaseConfig();
    const view = render(<Chat className="" {...config} />);
    await waitFor(() => expect(innerContainer()).not.toBeNull());
    expect(innerContainer().hostRendersCustomRequestFooter).toBe(false);

    const renderCustomRequestFooter = (): null => null;
    await act(async () => {
      view.rerender(
        <Chat
          className=""
          {...config}
          renderCustomRequestFooter={renderCustomRequestFooter}
        />
      );
    });
    await waitFor(() =>
      expect(innerContainer().hostRendersCustomRequestFooter).toBe(true)
    );
  });
});
