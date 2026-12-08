/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { consoleWarn } from './miscUtils';

/**
 * The locale the chat uses when none is set, or when the browser can't format the one that is.
 */
const DEFAULT_LOCALE = 'en';

/**
 * Resolves the configured locale to a language tag the browser's `Intl` API formats without falling back to its own
 * default locale. An underscore reads as a hyphen, and case doesn't matter. A missing locale gives `en`; a tag that
 * isn't valid, or that the browser doesn't support, gives `en` with a warning.
 *
 * @param requested The locale from the public config.
 * @returns The canonical tag, such as `en-GB`, or `en`.
 */
function resolveLocale(requested: string | undefined): string {
  if (!requested) {
    return DEFAULT_LOCALE;
  }

  try {
    const [canonical] = Intl.getCanonicalLocales(requested.replace(/_/g, '-'));
    if (
      canonical &&
      Intl.DateTimeFormat.supportedLocalesOf(canonical).length > 0
    ) {
      return canonical;
    }
  } catch {
    // A malformed tag makes `getCanonicalLocales` throw a RangeError; it falls back below.
  }

  consoleWarn(
    `The locale "${requested}" isn't a language tag this browser supports. The chat uses "${DEFAULT_LOCALE}".`
  );
  return DEFAULT_LOCALE;
}

export { resolveLocale };
