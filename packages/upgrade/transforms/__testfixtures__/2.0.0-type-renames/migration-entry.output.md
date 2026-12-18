---
title: The custom panel options type is split
summary: Use the default or workspace panel options type instead.
issues: [1234]
items:
  - key: CustomPanelConfigOptions
    kind: symbol
    change: removed
    detection: compile
    replacement: [DefaultCustomPanelOpenOptions, WorkspaceCustomPanelOpenOptions]
  - key: ChatInstance.openPanel
    kind: symbol
    change: renamed
    detection: compile
    aliases: [ChatInstance.panel]
    replacement:
      - ChatUIInstance.customPanels
      - { key: ChatUIConfig.panels, kind: symbol }
---

### Who is affected

Hosts that pass `CustomPanelConfigOptions` or call `ChatInstance.openPanel`. Use {@link DefaultCustomPanelOpenOptions} instead.

### Before (1.x)

```ts
import type { ChatInstance, CustomPanelConfigOptions } from '@carbon/ai-chat';
```

### After (2.0)

```ts
import type { ChatUIInstance, DefaultCustomPanelOpenOptions } from '@carbon/ai-chat';
```
