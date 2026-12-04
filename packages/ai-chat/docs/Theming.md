---
title: Theming
---

## Overview

Set the chat's Carbon theme with CSS on your page. The chat reads the Carbon `--cds-*` tokens that cascade into it, so it follows the theme your page sets. If your page sets no Carbon theme, the chat uses Carbon's white values, even on a dark page. To make it dark, add a dark theme's tokens to your page, as shown below.

## Use your page's Carbon theme

If your site already uses Carbon, the chat picks up its theme. You don't need to configure anything.

## Add a Carbon theme to a page that doesn't use Carbon

Add Carbon's theme tokens at the root of your page. With Sass and `@carbon/styles`:

```scss
@use '@carbon/styles/scss/themes';
@use '@carbon/styles/scss/theme';
@use '@carbon/styles/scss/components/button/tokens' as button-tokens;
@use '@carbon/styles/scss/components/tag/tokens' as tag-tokens;

// Register the component tokens first, so the theme sets them for the chat's buttons and tags.
@include theme.add-component-tokens(button-tokens.$button-tokens);
@include theme.add-component-tokens(tag-tokens.$tag-tokens);

:root {
  @include theme.theme(themes.$g100);
}
```

Use `themes.$white`, `themes.$g10`, `themes.$g90`, or `themes.$g100`. Without the button and tag tokens, a dark theme leaves the chat's secondary and tertiary buttons and its tags light. Set the theme on `:root`, not on an element around the chat. The chat checks the page root to decide whether the theme is light or dark, so a theme set on a smaller element can leave parts of the chat in the wrong mode.

## Override specific colors

The chat exposes two layers of CSS custom properties:

- `--cds-aichat-*` tokens style the chat's own shell and launcher.
- The underlying Carbon `--cds-*` tokens style the Carbon components rendered inside the chat — buttons, links, inputs, and surfaces.

Set them on an element that contains the chat. They inherit through the chat's shadow boundary, so the chat picks them up:

```css
.my-host {
  /* Chat shell tokens */
  --cds-aichat-prompt-border: 1px solid #1a1a2e;
  /* Carbon component tokens */
  --cds-link-primary: #1a1a2e;
  --cds-button-primary: #1a1a2e;
}
```

## Moving from 1.x

The chat no longer takes a Carbon theme or token overrides from config. To move a 1.x setup to CSS, see the [theming changes](./Migration-2.0.0-theming.md) in the 2.0.0 migration guide.

## Related

- [Layout](./Layout.md) — the `--cds-aichat-*` sizing and placement tokens. [Launcher](./Launcher.md) covers the launcher and unread-indicator tokens.
- [@carbon/themes](https://github.com/carbon-design-system/carbon/tree/main/packages/themes) — theme tokens and palette.
- {@link PublicConfig} — full config reference.
