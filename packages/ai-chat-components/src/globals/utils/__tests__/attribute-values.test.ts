/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { toAttributeValue, toSpreadAttributes } from '../attribute-values';

describe('toAttributeValue', () => {
  it.each([false, null, undefined])('marks %p as absent', (value) => {
    expect(toAttributeValue(value)).toBeUndefined();
  });

  it('turns true into an empty string', () => {
    expect(toAttributeValue(true)).toBe('');
  });

  it('converts other values with String()', () => {
    expect(toAttributeValue('Search chats')).toBe('Search chats');
    expect(toAttributeValue('')).toBe('');
    expect(toAttributeValue(0)).toBe('0');
  });
});

describe('toSpreadAttributes', () => {
  it('leaves out keys whose value is false, null, or undefined', () => {
    expect(
      toSpreadAttributes({
        disabled: false,
        placeholder: null,
        value: undefined,
      })
    ).toEqual({});
  });

  it('keeps the other keys as attribute strings', () => {
    expect(
      toSpreadAttributes({
        disabled: true,
        placeholder: 'Search chats',
        value: '',
      })
    ).toEqual({ disabled: '', placeholder: 'Search chats', value: '' });
  });
});
