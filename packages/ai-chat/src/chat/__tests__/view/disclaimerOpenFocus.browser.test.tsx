/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act } from '@testing-library/react';
import { userEvent } from 'vitest/browser';

import { ChatInstance, PageObjectId, PublicConfig } from '../../../aiChatEntry';
import {
  byTestId,
  contractChat,
  contractElement,
  focusHostButton,
  pause,
} from '../helpers/contract';
import {
  FOCUS_WAIT,
  HOSTS,
  focusSetup,
  hasFocus,
  isVisible,
} from '../helpers/browserFocus';

/**
 * Where focus lands when the chat first opens on the disclaimer. Its Accept
 * button stays disabled until the chat checks that the text was read, so the
 * open's own focus request comes before Accept can take focus.
 */

focusSetup();

/** Mounts the chat on `host` with a short disclaimer, open unless told not to. */
async function mountDisclaimer(
  host: (typeof HOSTS)[number],
  config: Partial<PublicConfig> = {}
): Promise<ChatInstance> {
  const merged = {
    launcher: { isOn: false },
    openChatByDefault: true,
    messaging: { skipWelcome: true },
    disclaimer: {
      isOn: true,
      disclaimerHTML: '<p>A short disclaimer that fits without scrolling.</p>',
    },
    ...config,
  };
  const { instance } =
    host === 'react'
      ? await contractChat(merged)
      : await contractElement('cds-aichat-custom-element', {
          properties: merged,
          attributes: { style: 'display: block; width: 360px; height: 600px' },
        });
  return instance;
}

function accept(): HTMLElement {
  return byTestId(PageObjectId.DISCLAIMER_ACCEPT_BUTTON);
}

/** Waits until Accept shows and can be pressed. */
async function waitForAcceptEnabled() {
  await expect
    .poll(
      () => isVisible(accept()) && !accept().hasAttribute('disabled'),
      FOCUS_WAIT
    )
    .toBe(true);
}

describe.each(HOSTS)('disclaimer first open on %s', (host) => {
  it('focuses Accept once it can be pressed', async () => {
    await mountDisclaimer(host);
    await waitForAcceptEnabled();
    await expect.poll(() => hasFocus(accept()), FOCUS_WAIT).toBe(true);
  });

  it('leaves focus on a page control the user moved to before Accept could be pressed', async () => {
    await mountDisclaimer(host);
    await expect
      .poll(
        () => isVisible(byTestId(PageObjectId.DISCLAIMER_PANEL)),
        FOCUS_WAIT
      )
      .toBe(true);
    const pageControl = focusHostButton();
    await waitForAcceptEnabled();
    // Outlast the chat's checks of whether the text was read.
    await pause(600);
    expect(hasFocus(pageControl)).toBe(true);
  });

  it('takes no focus when the host turned off focus on a page-load open', async () => {
    await mountDisclaimer(host, { shouldTakeFocusIfOpensAutomatically: false });
    await waitForAcceptEnabled();
    await pause(600);
    expect(hasFocus(accept())).toBe(false);
  });
});

it('focuses Accept when the launcher opens the chat on the disclaimer', async () => {
  await mountDisclaimer('react', {
    launcher: { isOn: true },
    openChatByDefault: false,
  });
  const launcher = () => byTestId(PageObjectId.LAUNCHER);
  await expect.poll(() => isVisible(launcher()), FOCUS_WAIT).toBe(true);
  await act(async () => {
    await userEvent.click(launcher());
  });
  await waitForAcceptEnabled();
  await expect.poll(() => hasFocus(accept()), FOCUS_WAIT).toBe(true);
});
