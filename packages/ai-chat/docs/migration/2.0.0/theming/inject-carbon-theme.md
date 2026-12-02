---
title: The chat no longer forces a Carbon theme
summary: Remove injectCarbonTheme and the CarbonTheme import, and set the Carbon theme with CSS on your page.
issues: [1792]
items:
  - key: injectCarbonTheme
    kind: config
    change: removed
    detection: silent
  - key: inject-carbon-theme
    kind: attribute
    element: cds-aichat-container
    change: removed
    detection: silent
  - key: inject-carbon-theme
    kind: attribute
    element: cds-aichat-custom-element
    change: removed
    detection: silent
  - key: CarbonTheme
    kind: symbol
    change: removed
    detection: runtime
---

### Who is affected

Hosts that set `injectCarbonTheme` in config, as a React prop, as a property, or as the `inject-carbon-theme` attribute. A TypeScript host that writes the field in a config literal gets a type error. Other hosts get no signal: the chat ignores the setting and uses the theme your page sets, or Carbon's white values if your page sets none.

Hosts that import `CarbonTheme`. The package no longer exports it, because `injectCarbonTheme` was its only use. A TypeScript or bundled build fails on the import. A page that loads modules without a bundler fails when it runs.

### What to do

Remove the setting and the `CarbonTheme` import. Add the Carbon theme's tokens to your page, as the [Theming](../../../Theming.md) guide shows. Your page's `--cds-*` overrides now reach the Carbon components inside the chat.

If your own code compares theme names, use the strings `white`, `g10`, `g90`, and `g100`.

### Before (1.x)

```ts
import { CarbonTheme, type PublicConfig } from '@carbon/ai-chat';

const config: PublicConfig = { injectCarbonTheme: CarbonTheme.G100 };
```

### After (2.0)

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
