/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act, waitFor } from '@testing-library/react';

import {
  contractChat,
  contractSetup,
  mainPanelText,
  textResponse,
} from '../helpers/contract';

/**
 * The plural rules in `strings` follow `locale`. Polish has a `few` form that
 * English lacks, and 1.x used English rules for it.
 */

const STRINGS = {
  codeSnippet_lineCount:
    '{count, plural, one {jedna linia} few {kilka linii} other {wiele linii}}',
};
const TWO_LINES = '```text\nalpha\nbeta\n```';

// @covers config.locale config.strings
describe('plural rules in strings', () => {
  contractSetup();

  it.each([
    ['pl', 'kilka linii'],
    ['en', 'wiele linii'],
  ])('use the rules of locale %s', async (locale, expected) => {
    const { instance } = await contractChat({
      openChatByDefault: true,
      messaging: { skipWelcome: true },
      locale,
      strings: STRINGS,
    });
    await act(() =>
      instance.messaging.addMessage(textResponse(TWO_LINES, 'code'))
    );
    await waitFor(() => expect(mainPanelText()).toContain(expected));
  });
});
