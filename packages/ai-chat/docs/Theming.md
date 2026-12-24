---
title: Theming
---

## Overview

Set the chat's Carbon theme with CSS on your page. The chat reads the Carbon `--cds-*` tokens that cascade into it, so it follows the theme your page sets. If your page sets no Carbon theme, the chat uses Carbon's white values, even on a dark page. To make it dark, add a dark theme's tokens to your page, as shown below.

## Use your page's Carbon theme

If your site already uses Carbon, the chat picks up its theme. You don't need to configure anything.

## Add a Carbon theme to a page that doesn't use Carbon

Add Carbon's theme tokens to your page. This example sets them at the root, with Sass and `@carbon/styles`:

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

Use `themes.$white`, `themes.$g10`, `themes.$g90`, or `themes.$g100`. Without the button and tag tokens, a dark theme leaves the chat's secondary and tertiary buttons and its tags light.

## Where to set the theme

Set the theme on the page, on an element that contains the chat, or on the chat's element. The chat reads it where its element sits. A floating chat draws in a corner of the window, but it still takes the theme from where its element sits in the page.

The chat picks its light or dark art and its dark scrollbar from `--cds-color-scheme`. Carbon's themes and zone classes set it. When it isn't `dark`, the chat shows its light art and the browser's own scrollbar. Browsers without CSS style queries, such as Chrome 109, always show the light art.

The chat sets no layer level of its own. It sets the layer tokens, such as `--cds-layer` and `--cds-field`, from the first-layer tokens where it sits, such as `--cds-layer-01` and `--cds-field-01`. For any your page doesn't set, it uses Carbon's first-layer values. So to color the chat's layers, use a Carbon theme or set the `-01` tokens, as in 1.x.

## Hand-set tokens

If you set Carbon tokens by hand instead of with a theme, add `--cds-color-scheme: dark` on a dark page:

```css
.my-host {
  --cds-background: #161616;
  --cds-text-primary: #f4f4f4;
  --cds-color-scheme: dark;
}
```

To color the chat's layers by hand, set the first-layer tokens, such as `--cds-layer-01`, `--cds-field-01`, and `--cds-border-subtle-00`. The chat sets `--cds-layer`, `--cds-field`, and the other layer tokens from them, so a value you set on those yourself doesn't reach the chat. For what changed from 1.x, see the [theming changes](./Migration-2.0.0-theming.md).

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
