---
title: The chat element is now cds-aichat
summary: Use the cds-aichat tag and its entry path, since the old tag still works as a deprecated alias.
issues: [1535]
items:
  - key: cds-aichat-custom-element
    kind: element
    change: deprecated
    replacement: [cds-aichat]
    detection: silent
  - key: CdsAiChatCustomElementAttributes
    kind: symbol
    change: deprecated
    replacement: [CdsAiChatAttributes]
    detection: silent
  - key: '@carbon/ai-chat/dist/es/web-components/cds-aichat-custom-element/index.js'
    kind: import-path
    change: renamed
    replacement: ['@carbon/ai-chat/es/web-components/cds-aichat/index.js']
    detection: runtime
---

### Who is affected

Web component hosts that use `cds-aichat-custom-element`. The element is now `cds-aichat`. The old tag still works, as a deprecated alias of the same element, so it boots and acts the same. Either chat entry, new or old, adds both tags, so old markup works with either one.

`CdsAiChatCustomElementAttributes` is now another name for {@link CdsAiChatAttributes}. Your editor strikes it through, but it still compiles.

The old entry and class module still load from `es/`, and are deprecated:

```text
@carbon/ai-chat/es/web-components/cds-aichat-custom-element/index.js
@carbon/ai-chat/es/web-components/cds-aichat-custom-element/cds-aichat-custom-element.js
```

The `dist/es/` form fails, because 2.0 drops every `dist/` path. See [Registration](../../../Migration-2.0.0-registration.md).

### What to do

- Import the new entry, `@carbon/ai-chat/es/web-components/cds-aichat/index.js`.
- Rename the tag in your markup, templates, and CSS.
- Style the input with `cds-aichat::part(prompt-container)`.
- Rename `CdsAiChatCustomElementAttributes` to `CdsAiChatAttributes`.

### Before (1.x)

```html
<script type="module">
  import '@carbon/ai-chat/dist/es/web-components/cds-aichat-custom-element/index.js';
</script>
<style>
  cds-aichat-custom-element::part(prompt-container) {
    border-radius: 0;
  }
</style>
<cds-aichat-custom-element class="my-chat"></cds-aichat-custom-element>
```

### After (2.0)

```html
<script type="module">
  import '@carbon/ai-chat/es/web-components/cds-aichat/index.js';
</script>
<style>
  cds-aichat::part(prompt-container) {
    border-radius: 0;
  }
</style>
<cds-aichat class="my-chat"></cds-aichat>
```
