---
title: Workspace events gate the change and report it read-only
summary: Set cancel in workspace:pre:open or workspace:pre:close to stop a change, stop editing workspace event data, and move work the chat must wait for into the pre events.
issues: [2847, 2969]
items:
  - key: BusEventType.WORKSPACE_PRE_OPEN
    kind: event
    change: behavior
    detection: silent
    aliases: ['workspace:pre:open']
  - key: BusEventType.WORKSPACE_OPEN
    kind: event
    change: behavior
    detection: silent
    aliases: ['workspace:open']
  - key: BusEventType.WORKSPACE_PRE_CLOSE
    kind: event
    change: behavior
    detection: silent
    aliases: ['workspace:pre:close']
  - key: BusEventType.WORKSPACE_CLOSE
    kind: event
    change: behavior
    detection: silent
    aliases: ['workspace:close']
---

### Who is affected

Hosts with a workspace event handler that:

- Edits `data`, such as `additionalData`, `message`, or `fullMessage`, to change what the chat stores.
- Reads the chat's state in `workspace:pre:open` and expects the new workspace ID or data there.
- Throws to stop an open or a close, or counts on the chat to wait for `workspace:open` or `workspace:close`.
- Counts on the order of events when one workspace replaces another.

Nothing warns you. Your code still compiles and runs.

### What changed

**The pre events run first, and can stop the change.** `workspace:pre:open` runs before the chat stores the new ID and data, so `state.workspace` still shows what was there before. `workspace:pre:close` runs while the workspace is still open. Set `cancel` to `true`, now or after an `await`, and nothing changes: no ID or data is stored, the workspace stays as it was, the matching `workspace:open` or `workspace:close` doesn't fire, and the call resolves with no error. A handler that throws or rejects stops the change the same way, and the call rejects with the value you threw.

**A new workspace's pre event runs before the old one closes.** When you open a workspace while another is open, the order is now `workspace:pre:open` for the new one, then `workspace:pre:close` and `workspace:close` for the old one, then `workspace:open`. If the old workspace's `workspace:pre:close` cancels or fails, the new one doesn't open, and the old one stays open. In 1.x a failure there was logged, and the old workspace closed anyway.

**Event data is read-only.** Every field of `data` is frozen in all four events. In 1.x, an edit to `additionalData`, `message`, or `fullMessage` changed what the chat stored. In 2.0 it changes nothing, and in strict-mode code it throws a `TypeError`. In a pre event, that throw stops the change. The events also carry a copy of `additionalData`, not the object you passed to `open()`.

**The post events are notices.** `workspace:open` and `workspace:close` still fire after the change. The chat doesn't wait for their handlers, so `open()` and `close()` can resolve first.

### What to do

- To stop an open or a close on purpose, set `cancel` in the pre event. Throw only for a real error.
- Pass the ID and data you want to `open()`. Don't edit them in an event.
- To change the message a preview card came from, call `messaging.upsertMessage` with the event's `messageID`.
- Move work the chat must wait for, such as loading the workspace's data, into `workspace:pre:open`.

### Before (1.x)

```ts
import {
  BusEventType,
  type BusEventWorkspacePreOpen,
  type ChatInstance,
} from '@carbon/ai-chat';

function stampWorkspaces(instance: ChatInstance) {
  instance.on({
    type: BusEventType.WORKSPACE_PRE_OPEN,
    handler: (event: BusEventWorkspacePreOpen) => {
      // 1.x: the chat stored this edit.
      (event.data.additionalData as { openedAt?: number }).openedAt =
        Date.now();
    },
  });
}
```

### After (2.0)

```ts
import {
  BusEventType,
  PanelType,
  type BusEventWorkspacePreOpen,
  type ChatInstance,
} from '@carbon/ai-chat';

// Your own check. It resolves to true when the user may open this workspace.
declare function canOpen(workspaceId: string | undefined): Promise<boolean>;

function openStampedWorkspace(instance: ChatInstance, workspaceId: string) {
  // Put what you want stored in the data you pass to open().
  return instance.customPanels.getPanel(PanelType.WORKSPACE).open({
    workspaceId,
    additionalData: { openedAt: Date.now() },
  });
}

function guardWorkspaces(instance: ChatInstance) {
  instance.on({
    type: BusEventType.WORKSPACE_PRE_OPEN,
    handler: async (event: BusEventWorkspacePreOpen) => {
      if (!(await canOpen(event.data.workspaceId))) {
        // Nothing is stored, and open() resolves.
        event.cancel = true;
      }
    },
  });
}
```
