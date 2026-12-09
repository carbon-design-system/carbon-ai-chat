---
title: The custom panel options type is split
summary: Use the default or workspace panel options type instead.
issues: [1234]
items:
  - key: CustomPanelConfigOptions
    kind: symbol
    change: removed
    detection: compile
    replacement: [DefaultCustomPanelConfigOptions, WorkspaceCustomPanelConfigOptions]
  - key: ChatInstance.openPanel
    kind: symbol
    change: renamed
    detection: compile
    aliases: [ChatInstance.panel]
    replacement:
      - ChatInstance.customPanels
      - { key: PublicConfig.panels, kind: symbol }
---

### Who is affected

Hosts that pass `CustomPanelConfigOptions` or call `ChatInstance.openPanel`. Use {@link DefaultCustomPanelConfigOptions} instead.

### Before (1.x)

```ts
import type { ChatInstance, CustomPanelConfigOptions } from '@carbon/ai-chat';
```

### After (2.0)

```ts
import type { ChatInstance, DefaultCustomPanelConfigOptions } from '@carbon/ai-chat';
```
