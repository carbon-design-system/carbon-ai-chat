/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { resolveLocale } from '../languageUtils';

// The configured locale resolves to a tag the runtime's Intl formats as
// itself, or to `en`.
describe('resolveLocale', () => {
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    // The suite keeps mock calls between cases, so start each case empty.
    warn.mockClear();
  });

  it.each([undefined, ''])('uses en without a warning for %j', (requested) => {
    expect(resolveLocale(requested)).toBe('en');
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([
    ['en-us', 'en-US'],
    ['en_GB', 'en-GB'],
    ['sv', 'sv'],
    ['fr-XX', 'fr-XX'],
  ])('resolves %s to %s', (requested, expected) => {
    expect(resolveLocale(requested)).toBe(expected);
    expect(warn).not.toHaveBeenCalled();
  });

  it.each(['xx', 'not a tag!'])(
    'falls back to en with one warning for %s',
    (requested) => {
      expect(resolveLocale(requested)).toBe('en');
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0][0])).toContain(`"${requested}"`);
    }
  );
});
