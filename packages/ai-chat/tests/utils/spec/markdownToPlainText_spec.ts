/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { markdownToPlainText } from '../../../src/chat/utils/markdownToPlainText';

describe('markdownToPlainText', () => {
  it('returns an empty string for empty input', () => {
    expect(markdownToPlainText('')).toBe('');
    expect(markdownToPlainText(undefined)).toBe('');
  });

  it('keeps plain text as it is', () => {
    expect(markdownToPlainText('Choose one')).toBe('Choose one');
  });

  it('drops emphasis, code, and link markup', () => {
    expect(
      markdownToPlainText(
        '**Pick** a _demo_ from [the list](https://x.y) `now`'
      )
    ).toBe('Pick a demo from the list now');
  });

  it('keeps image alt text', () => {
    expect(markdownToPlainText('Pick ![a logo](logo.png)')).toBe('Pick a logo');
  });

  it('separates blocks and lines with a space', () => {
    expect(markdownToPlainText('# Title\n\nFirst line\nsecond line')).toBe(
      'Title First line second line'
    );
  });

  it('drops HTML tags and keeps their text', () => {
    expect(markdownToPlainText('Pick <b>one</b>')).toBe('Pick one');
    expect(markdownToPlainText('<div>Pick one</div>')).toBe('Pick one');
  });

  it('keeps HTML as literal text when HTML is removed', () => {
    expect(markdownToPlainText('Pick <b>one</b>', true)).toBe(
      'Pick <b>one</b>'
    );
  });
});
