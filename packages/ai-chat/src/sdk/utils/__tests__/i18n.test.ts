/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { createIntl } from '../i18n';

// Message times format through `intl.formatTime`.
describe('createIntl formatTime', () => {
  const at = new Date(2026, 0, 2, 18, 45);

  it('writes the hour and minute in the locale’s style', () => {
    const intl = createIntl({ locale: 'en-GB', messages: {} });
    expect(intl.formatTime(at)).toBe('18:45');
    // The cached default formatter gives the same text on a second call.
    expect(intl.formatTime(at)).toBe('18:45');
  });

  it('applies the options a call passes over the defaults', () => {
    const intl = createIntl({ locale: 'en-GB', messages: {} });
    // Warm the default formatter, so the options call can't reuse it.
    intl.formatTime(at);
    expect(intl.formatTime(at, { hour12: true })).toBe(
      new Intl.DateTimeFormat('en-GB', {
        hour: 'numeric',
        minute: 'numeric',
        hour12: true,
      }).format(at)
    );
    expect(intl.formatTime(at, { hour12: true })).not.toBe('18:45');
  });

  it('returns "Invalid Date" for an invalid date without logging', () => {
    const error = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    error.mockClear();
    const intl = createIntl({ locale: 'en', messages: {} });
    expect(intl.formatTime(new Date(NaN))).toBe('Invalid Date');
    expect(error).not.toHaveBeenCalled();
  });
});
