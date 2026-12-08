---
title: Times follow the browser's locale data
summary: Set locale to any language tag the browser supports, and add dayjs to your own dependencies if your code imports it.
issues: [1977]
items:
  - key: locale
    kind: config
    change: behavior
    detection: silent
  - key: dayjs
    kind: import-path
    change: removed
    detection: runtime
---

### Who is affected

Hosts that set `locale`, hosts whose tests match the text of a message time, and hosts whose code imports `dayjs` without listing it in their own `package.json`.

A bundled host that imports `dayjs` this way gets a build error; a page with no bundler fails when it runs. Nothing warns about the locale changes.

### What changes

The chat writes message times with the browser's `Intl.DateTimeFormat` instead of the dayjs library.

- **More locales work.** 1.x formatted times for 36 locales and used English for any other, such as `sv` or `pl`. 2.0 formats times for every language tag the browser supports.
- **Your strings follow the locale too.** Plural and number rules in your `strings` now use the locale you set. In 1.x, a locale outside the 36 used English rules.
- **Some times look different.** The browser's locale data now decides the format, so a time can differ from 1.x, and between browsers. For example, `ar` used Arabic-Indic digits and a 24-hour clock in 1.x; most browsers now show Western digits and a 12-hour clock.
- **The fallback stays.** An unsupported locale, or one that isn't a valid tag, still gets `en`. The chat now logs a warning instead of an error. An underscore still works in place of a hyphen: `en_GB` reads as `en-GB`.
- **`@carbon/ai-chat` no longer installs dayjs.** `loadAllLazyDeps` from `@carbon/ai-chat/server` no longer loads dayjs locale files; you call it the same way.

### What to do

- Keep setting {@link PublicConfig.locale | locale}. Remove any workaround that mapped an unsupported locale to one of the 1.x 36.
- Check translated `strings` that use plural or number formatting under the locale you set.
- Update tests that compare a message time to fixed text. Build the expected text with `Intl.DateTimeFormat` in the same environment instead.
- If your code imports `dayjs`, add it to your own dependencies.
