---
title: The LayoutCustomProperties enum is gone
summary: Write each custom property name as a string, such as --cds-aichat-width.
issues: [1958, 1792]
items:
  - key: LayoutCustomProperties
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.height
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.max_height
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.width
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.min_height
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.max_width
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.z_index
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.bottom_position
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.right_position
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.top_position
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.left_position
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.launcher_default_size
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.launcher_position_bottom
    kind: symbol
    change: removed
    detection: runtime
    aliases: [launcher-position-bottom]
  - key: LayoutCustomProperties.launcher_position_right
    kind: symbol
    change: removed
    detection: runtime
    aliases: [launcher-position-right]
  - key: LayoutCustomProperties.launcher_extended_width
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.messages_max_width
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.messages_min_width
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.workspace_min_width
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.history_width
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.card_max_width
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.launcher_color_background
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.launcher_color_avatar
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.launcher_color_background_hover
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.launcher_color_background_active
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.launcher_color_focus_border
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.launcher_mobile_color_text
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.launcher_expanded_message_color_text
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.launcher_expanded_message_color_background
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.launcher_expanded_message_color_background_hover
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.launcher_expanded_message_color_background_active
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.launcher_expanded_message_color_focus_border
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.unread_indicator_color_background
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.unread_indicator_color_text
    kind: symbol
    change: removed
    detection: runtime
  - key: LayoutCustomProperties.prompt_border
    kind: symbol
    change: removed
    detection: runtime
---

### Who is affected

Hosts that import `LayoutCustomProperties`, usually to build a custom property name such as `--cds-aichat-width`. A TypeScript or bundled build fails on the import. A page that loads modules without a bundler fails when it runs.

### What to do

Remove the import and write the full name as a string. Each member's value was the name without its `--cds-aichat-` prefix, so `LayoutCustomProperties.width` becomes `--cds-aichat-width`. The custom properties themselves stay. The [Layout](../../../Layout.md) guide lists the ones the chat reads.

### Before (1.x)

```ts
import { LayoutCustomProperties } from '@carbon/ai-chat';

chatElement.style.setProperty(
  `--cds-aichat-${LayoutCustomProperties.width}`,
  '420px'
);
```

### After (2.0)

```ts
chatElement.style.setProperty('--cds-aichat-width', '420px');
```
