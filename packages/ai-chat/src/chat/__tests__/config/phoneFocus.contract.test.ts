/**
 * @vitest-environment-options {"settings":{"navigator":{"userAgent":"Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148"}}}
 */

/* eslint jsdoc/check-tag-names: ["error", { "definedTags": ["vitest-environment-options"] }] */

/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

// The chat decides whether it runs on a phone once, from the user agent, when
// it loads, so this file runs under a phone's user agent (the docblock above).

import { act } from '@testing-library/react';

// The chat reads the screen size once, when it loads. A phone's screen is
// narrow; jsdom's screen measured 0 by 0, and happy-dom's is 1024 by 768.
vi.hoisted(() => {
  Object.defineProperties(window.screen, {
    width: { configurable: true, value: 390 },
    height: { configurable: true, value: 844 },
  });
});

import { ViewType } from '../../../aiChatEntry.js';
import {
  changeView,
  contractChat,
  contractSetup,
} from '../helpers/contract/index.js';

// @covers instance.requestFocus
describe('focus on a phone', () => {
  contractSetup();

  it('never moves focus: requestFocus returns false with the main window open', async () => {
    const { instance } = await contractChat({
      messaging: { skipWelcome: true },
    });
    await changeView(instance, ViewType.MAIN_WINDOW);
    let result: boolean | void;
    await act(async () => {
      result = instance.requestFocus();
    });
    expect(result).toBe(false);
  });
});
