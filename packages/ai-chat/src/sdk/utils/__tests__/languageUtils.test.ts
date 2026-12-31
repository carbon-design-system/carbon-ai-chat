/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { loadLocale } from '../languageUtils';

describe('loadLocale', () => {
  it('warns, not errors, when it falls back to English for an unknown locale', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    warn.mockClear();
    error.mockClear();
    await loadLocale('zz-zz');
    const warnings = warn.mock.calls.map(([text]) => String(text));
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(/^\[Chat dev\] The requested locale "zz-zz"/);
    expect(error).not.toHaveBeenCalled();
  });
});
