/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { createIntl } from '../i18n';

describe('createIntl', () => {
  it('warns once about a missing key, however often the chat reads it', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    warn.mockClear();
    const intl = createIntl({ locale: 'en', messages: {} });
    expect(intl.formatMessage({ id: 'missing_key' })).toBe('missing_key');
    expect(intl.formatMessage({ id: 'missing_key' })).toBe('missing_key');
    expect(warn.mock.calls.map(([text]) => text)).toEqual([
      '[Chat dev] Missing translation for key: "missing_key"',
    ]);
  });
});
