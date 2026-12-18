---
title: Workspace ID fields spell ID in capitals
summary: Rename workspaceId to workspaceID where you open the workspace panel and where you read workspace events.
issues: [2938]
items:
  - key: WorkspaceCustomPanelConfigOptions.workspaceId
    kind: symbol
    change: renamed
    detection: silent
    replacement: [WorkspaceCustomPanelOpenOptions.workspaceID]
  - key: BusEventWorkspacePreOpen.data.workspaceId
    kind: symbol
    change: renamed
    detection: silent
    replacement: [BusEventWorkspacePreOpen.data.workspaceID]
  - key: BusEventWorkspaceOpen.data.workspaceId
    kind: symbol
    change: renamed
    detection: silent
    replacement: [BusEventWorkspaceOpen.data.workspaceID]
  - key: BusEventWorkspacePreClose.data.workspaceId
    kind: symbol
    change: renamed
    detection: silent
    replacement: [BusEventWorkspacePreClose.data.workspaceID]
  - key: BusEventWorkspaceClose.data.workspaceId
    kind: symbol
    change: renamed
    detection: silent
    replacement: [BusEventWorkspaceClose.data.workspaceID]
---

### Who is affected

Hosts that pass a workspace ID when they open the workspace panel, and hosts that read the ID from the four workspace events. Fields now spell `ID` in capitals, like {@link WorkspaceCustomPanelState.workspaceID} in chat state already did in 1.x.

A TypeScript host gets a type error at each place it writes or reads `workspaceId`. A JavaScript host gets no error: the panel opens without an ID, and the events' `workspaceId` reads `undefined`.

`ChatState.activeResponseId` is also spelled `activeResponseID` in 2.0.0. Its meaning changes too, so its entry is on the [session page](../../../Migration-2.0.0-session.md).

### What to do

Search your code for `workspaceId` and rename each use that opens the workspace panel or reads a workspace event to `workspaceID`. The type-rename codemod doesn't rename fields.

### Before (1.x)

```ts
import { BusEventType, PanelType } from '@carbon/ai-chat';
import type { BusEventWorkspaceOpen, ChatInstance } from '@carbon/ai-chat';

function openOrders(instance: ChatInstance) {
  instance.on({
    type: BusEventType.WORKSPACE_OPEN,
    handler: (event: BusEventWorkspaceOpen) => {
      console.log('Opened', event.data.workspaceId);
    },
  });
  instance.customPanels
    .getPanel(PanelType.WORKSPACE)
    .open({ workspaceId: 'orders' });
}
```

### After (2.0)

```ts
import { BusEventType, PanelType } from '@carbon/ai-chat';
import type { BusEventWorkspaceOpen, ChatUIInstance } from '@carbon/ai-chat';

function openOrders(instance: ChatUIInstance) {
  instance.on({
    type: BusEventType.WORKSPACE_OPEN,
    handler: (event: BusEventWorkspaceOpen) => {
      console.log('Opened', event.data.workspaceID);
    },
  });
  instance.customPanels
    .getPanel(PanelType.WORKSPACE)
    .open({ workspaceID: 'orders' });
}
```
