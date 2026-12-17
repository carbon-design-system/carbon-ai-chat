/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import {
  sanitizeDateFormat,
  toUserDateFormat,
  toAssistantDateFormat,
  isValidTypedDate,
} from '../../../src/chat/utils/dateUtils';

describe('dateUtils', () => {
  describe('sanitizeDateFormat', () => {
    it('should remove spaces and periods from format', () => {
      expect(sanitizeDateFormat('mm/dd/yyyy.')).toBe('mm/dd/yyyy');
      expect(sanitizeDateFormat('mm / dd / yyyy')).toBe('mm/dd/yyyy');
    });

    it('should convert single m to mm', () => {
      expect(sanitizeDateFormat('m/dd/yyyy')).toBe('mm/dd/yyyy');
    });

    it('should convert single d to dd', () => {
      expect(sanitizeDateFormat('mm/d/yyyy')).toBe('mm/dd/yyyy');
    });

    it('should handle both single m and d', () => {
      expect(sanitizeDateFormat('m/d/yyyy')).toBe('mm/dd/yyyy');
    });

    it('should not modify already correct format', () => {
      expect(sanitizeDateFormat('mm/dd/yyyy')).toBe('mm/dd/yyyy');
    });

    it('should handle different separators', () => {
      expect(sanitizeDateFormat('mm-dd-yyyy')).toBe('mm-dd-yyyy');
      expect(sanitizeDateFormat('mm.dd.yyyy')).toBe('mm.dd.yyyy'); // periods are not removed unless at end
    });
  });

  describe('toUserDateFormat', () => {
    it('should format date according to provided format', () => {
      const date = new Date(2023, 11, 25); // December 25, 2023
      expect(toUserDateFormat(date, 'mm/dd/yyyy')).toBe('12/25/2023');
    });

    it('should pad single-digit day and month', () => {
      const date = new Date(2023, 0, 5); // January 5, 2023
      expect(toUserDateFormat(date, 'mm/dd/yyyy')).toBe('01/05/2023');
    });

    it('should handle different separators', () => {
      const date = new Date(2023, 11, 25);
      expect(toUserDateFormat(date, 'mm-dd-yyyy')).toBe('12-25-2023');
      expect(toUserDateFormat(date, 'dd/mm/yyyy')).toBe('25/12/2023');
    });

    it('should handle different order', () => {
      const date = new Date(2023, 11, 25);
      expect(toUserDateFormat(date, 'yyyy-mm-dd')).toBe('2023-12-25');
      expect(toUserDateFormat(date, 'dd.mm.yyyy')).toBe('25.12.2023');
    });
  });

  describe('toAssistantDateFormat', () => {
    it('should format date as yyyy-mm-dd', () => {
      const date = new Date(2023, 11, 25); // December 25, 2023
      expect(toAssistantDateFormat(date)).toBe('2023-12-25');
    });

    it('should pad single-digit day and month', () => {
      const date = new Date(2023, 0, 5); // January 5, 2023
      expect(toAssistantDateFormat(date)).toBe('2023-01-05');
    });

    it('should handle leap year', () => {
      const date = new Date(2024, 1, 29); // February 29, 2024
      expect(toAssistantDateFormat(date)).toBe('2024-02-29');
    });

    it('should handle year boundaries', () => {
      const date = new Date(2023, 11, 31); // December 31, 2023
      expect(toAssistantDateFormat(date)).toBe('2023-12-31');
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
});
