/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { isValidTypedDate, sanitizeDateFormat } from '../dateUtils';

// A locale's short date format can use one letter for the month or day. The
// date picker's formatter needs the two-letter tokens.
describe('sanitizeDateFormat', () => {
  it('should convert single m to mm', () => {
    expect(sanitizeDateFormat('m/dd/yyyy')).toBe('mm/dd/yyyy');
  });

  it('should convert single d to dd', () => {
    expect(sanitizeDateFormat('mm/d/yyyy')).toBe('mm/dd/yyyy');
  });

  it('should handle both single m and d', () => {
    expect(sanitizeDateFormat('m/d/yyyy')).toBe('mm/dd/yyyy');
  });
});

describe('isValidTypedDate', () => {
  it.each([
    ['11/17/2026', 'm/d/Y'],
    ['1/5/2026', 'm/d/Y'],
    ['17/11/2026', 'd/m/Y'],
    ['2026-11-17', 'Y-m-d'],
    ['02/29/2024', 'm/d/Y'],
    ['29/02/2024', 'd/m/Y'],
    [' 11/17/2026 ', 'm/d/Y'],
    ['17.11.2026', 'd/m/Y'],
    ['2026.11.17', 'Y/m/d'],
    ['11-17-2026', 'm/d/Y'],
  ])('accepts %s for %s', (text, format) => {
    expect(isValidTypedDate(text, format)).toBe(true);
  });

  it.each([
    ['14/40/2025', 'm/d/Y'],
    ['02/30/2025', 'm/d/Y'],
    ['02/29/2025', 'm/d/Y'],
    ['29/02/2025', 'd/m/Y'],
    ['2025-02-30', 'Y-m-d'],
    ['77/77/7777', 'm/d/Y'],
    ['00/10/2025', 'm/d/Y'],
    ['10/00/2025', 'm/d/Y'],
    ['test', 'm/d/Y'],
    ['', 'm/d/Y'],
    ['11/17', 'm/d/Y'],
    ['11/17/26', 'm/d/Y'],
    ['11/17/20266', 'm/d/Y'],
    ['11/17/2026/1', 'm/d/Y'],
    ['31.02.2026', 'd/m/Y'],
    ['1a/17/2026', 'm/d/Y'],
    ['17/11/2026', 'm/d/Y'],
  ])('rejects %s for %s', (text, format) => {
    expect(isValidTypedDate(text, format)).toBe(false);
  });
});
