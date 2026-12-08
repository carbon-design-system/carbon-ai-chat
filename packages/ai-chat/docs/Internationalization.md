---
title: Internationalization
---

## Overview

Translate the chat's built-in text, format times for a region, and render right-to-left languages.

## Languages

Most content in Carbon AI Chat originates from an assistant, so it displays in whatever language the assistant wrote it in. Some text is hard-coded, however, such as the "Type something..." placeholder in the input field; these strings display in English by default, but you can change them.

To change any text string, pass a {@link PublicConfig.strings | strings} prop to the React or web component, providing a partial language pack object that merges with the defaults. The {@link LanguagePack} type lists the available string keys.

Language packs use the [ICU Message Format](http://userguide.icu-project.org/formatparse/messages).

Example (React):

```tsx
<ChatContainer strings={{ input_placeholder: 'Ask me anything...' }} />
```

Example (Lit web component):

```html
<cds-aichat-container .strings=${{ input_placeholder: "Ask me anything..." }}>
</cds-aichat-container>
```

## Locales

Set {@link PublicConfig.locale | locale} to a language tag, such as `en-GB` or `sv`. The locale sets how the chat writes times and which plural rules apply to translated text. It doesn't translate the interface; for that, see [Languages](#languages).

A region code changes the format, not just the language. With `en-US` a message time reads `6:45 PM`; with `en-GB` it reads `18:45`.

The chat formats with the browser's `Intl` API, so it supports every locale the browser does. Case doesn't matter, and an underscore works in place of a hyphen. If the browser doesn't support the locale, or it isn't a valid tag, the chat uses `en` and logs a warning.

## Bi-directional support

Some languages read from left to right (`ltr`) while others read from right to left (`rtl`), and Carbon AI Chat renders text in the same direction as the page by following the `dir` attribute on the `<html>` tag.

## Related

- [Overview](./Overview.md) — install and configure the chat.
- {@link PublicConfig} — the full configuration reference, including {@link PublicConfig.strings} and {@link PublicConfig.locale}.
