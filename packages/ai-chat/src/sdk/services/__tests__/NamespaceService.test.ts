/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { MAX_NAMESPACE_LENGTH, truncateNamespace } from '../NamespaceService';

describe('truncateNamespace', () => {
  it('passes a missing or empty namespace through', () => {
    expect(truncateNamespace(undefined)).toBeUndefined();
    expect(truncateNamespace('')).toBe('');
  });

  it('keeps a namespace of exactly 64 code units', () => {
    const exact = 'a'.repeat(MAX_NAMESPACE_LENGTH);
    expect(MAX_NAMESPACE_LENGTH).toBe(64);
    expect(truncateNamespace(exact)).toBe(exact);
  });

  it('cuts a longer namespace to its first 64 code units', () => {
    const long = 'a'.repeat(64) + 'b';
    expect(truncateNamespace(long)).toBe('a'.repeat(64));
  });

  it('backs off one unit rather than split a surrogate pair', () => {
    // The emoji's two units sit at indexes 63 and 64.
    expect(truncateNamespace(`${'a'.repeat(63)}😀b`)).toBe('a'.repeat(63));
  });

  it('keeps a surrogate pair that ends at the 64th unit', () => {
    const kept = `${'a'.repeat(62)}😀`;
    expect(truncateNamespace(`${kept}b`)).toBe(kept);
  });
});
