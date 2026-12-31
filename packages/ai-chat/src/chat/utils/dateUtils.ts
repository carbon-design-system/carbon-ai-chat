/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { RIGHT_TO_LEFT_MARK } from '../../sdk/utils/constants';

// A regex object that checks for white space/right-left-mark characters in a string and a period at the end of a
// string.
const UNWANTED_CHARACTERS_REGEX = new RegExp(
  `[ ${RIGHT_TO_LEFT_MARK}]|\\.$`,
  'g'
);

/**
 * Returns the date format data that tells us the character separating the date values. The provided value can either
 * be a date format like "mm/dd/yyyy" or an actual date like "01/01/1997".
 *
 * @param value The value to use to get format data.
 */
function sanitizeDateFormat(value: string) {
  let format = value.replace(UNWANTED_CHARACTERS_REGEX, '');

  // If there is no mm token, this means the month if represented with just one m.
  if (!format.includes('mm')) {
    format = format.replace('m', 'mm');
  }
  // If there is no dd token, this means the month if represented with just one d.
  if (!format.includes('dd')) {
    format = format.replace('d', 'dd');
  }

  return format;
}

/**
 * Returns a date string from the provided date format using a date object. This function assumes the format tokens
 * include mm, dd, and yyyy.
 *
 * @param date A Date object.
 * @param format The date format to reference.
 */
function toUserDateFormat(date: Date, format: string) {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = String(date.getFullYear());
  return format.replace('dd', day).replace('mm', month).replace('yyyy', year);
}

/**
 * Returns a date string that is formatted in the manner that the assistant expects. This format is yyyy-mm-dd to
 * help avoid ambiguity with the meaning of the date.
 */
function toAssistantDateFormat(date: Date) {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = String(date.getFullYear());
  return `${year}-${month}-${day}`;
}

/**
 * Returns a date format valid for Flatpickr, using the tokens 'm' (month), 'd' (day), and 'Y' (4-digit year)
 * separated by '/' or '-'.
 *
 * @param format A sanitized date format string like "mm/dd/yyyy" or "yyyy-mm-dd".
 */
function getFlatpickrDateFormat(format: string) {
  const dash = format.includes('-') ? '-' : '/';
  const firstChar = format.toLocaleLowerCase().trim()[0];

  if (firstChar === 'm') {
    return `m${dash}d${dash}Y`;
  }

  if (firstChar === 'd') {
    return `d${dash}m${dash}Y`;
  }

  if (firstChar === 'y') {
    return `Y${dash}m${dash}d`;
  }

  throw Error(`The provided format ${format} is invalid.`);
}

/**
 * Returns true when the typed text is a real calendar date in the given flatpickr format. Flatpickr rolls
 * overflow like 14/40/2025 into another date, so this checks the text before it is parsed.
 *
 * Expects formats created by getFlatpickrDateFormat containing only 'm', 'd', and 'Y' tokens separated by '/' or '-'.
 * Flatpickr ignores which separator sits between the parts, and the placeholder uses the locale's own (such as "."),
 * so any of "/", "-", or "." is accepted in the typed text.
 *
 * @param text The text the user typed.
 * @param flatpickrFormat A format from getFlatpickrDateFormat, such as "m/d/Y", "d/m/Y", or "Y-m-d".
 */
function isValidTypedDate(text: string, flatpickrFormat: string) {
  const order = flatpickrFormat.split(/[-/]/);
  const parts = text.trim().split(/[./-]/);
  if (parts.length !== order.length || !parts.every((p) => /^\d+$/.test(p))) {
    return false;
  }

  const values: Record<string, number> = {};
  for (let i = 0; i < order.length; i++) {
    const maxLength = order[i] === 'Y' ? 4 : 2;
    const minLength = order[i] === 'Y' ? 4 : 1;
    if (parts[i].length < minLength || parts[i].length > maxLength) {
      return false;
    }
    values[order[i]] = Number(parts[i]);
  }

  const { m: month, d: day, Y: year } = values;
  // The Date constructor rolls overflow forward, so a real date is one that reads back the same.
  const date = new Date(year, month - 1, day);
  date.setFullYear(year);
  return (
    month >= 1 &&
    month <= 12 &&
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

export {
  sanitizeDateFormat,
  toUserDateFormat,
  toAssistantDateFormat,
  getFlatpickrDateFormat,
  isValidTypedDate,
};
