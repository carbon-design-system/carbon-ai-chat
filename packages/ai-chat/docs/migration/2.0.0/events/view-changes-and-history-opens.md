---
title: View changes and history opens
summary: Change or cancel the view only in view:pre:change, set cancel instead of cancelViewChange, and expect historyPanel:pre:open before every history panel open.
issues: [2847, 2969]
items:
  - key: BusEventType.VIEW_PRE_CHANGE
    kind: event
    change: behavior
    detection: silent
    aliases: ['view:pre:change']
  - key: BusEventType.VIEW_CHANGE
    kind: event
    change: behavior
    detection: silent
    aliases: ['view:change']
  - key: BusEventViewPreChange.cancelViewChange
    kind: symbol
    change: removed
    detection: silent
  - key: BusEventViewChange.cancelViewChange
    kind: symbol
    change: removed
    detection: silent
  - key: BusEventType.HISTORY_PANEL_PRE_OPEN
    kind: event
    change: behavior
    detection: silent
    aliases: ['historyPanel:pre:open']
---

### Who is affected

Hosts with a `view:pre:change`, `view:change`, or `historyPanel:pre:open` handler. In particular, hosts whose handlers:

- Set `cancelViewChange` in `view:pre:change` or `view:change`.
- Replace `newViewState` in `view:change` to change the view.
- Return a Promise from `view:change`, and count on `changeView` to wait for it.
- Throw in `historyPanel:pre:open`, or expect it to fire only from the mobile "View chats" menu item.

TypeScript hosts that name `cancelViewChange` get a build error. Other hosts get no warning: their code still runs.

### What changed

**`view:pre:change` is the one place to change or stop a view change.** Handlers can edit `newViewState`, or replace it, and the chat switches to that view. `oldViewState` is frozen. To stop the change, set `cancel` to `true`, now or after an `await`. The view stays, `view:change` doesn't fire, and `changeView` resolves. A handler that throws or rejects stops the change too, and `changeView` rejects with the value you threw. At load, the chat logs the error, keeps its current view, and still renders.

**`cancelViewChange` is gone from both view events.** In 1.x, it was a second way to cancel in `view:pre:change`. In `view:change`, it put the old view back after the change.

**`view:change` is a read-only notice.** It fires once the view has changed. The chat doesn't wait for a Promise a handler returns, so `changeView` resolves without it, and the next view change can start. Replacing `newViewState` changes nothing. A handler that throws is logged, and the view stays changed.

**`historyPanel:pre:open` gates every history panel open, and can cancel.** It fires before the panel opens, on every layout: from your `customPanels.getPanel(PanelType.HISTORY).open()` calls, and from the "View chats" menu item. An `open()` while the panel is already open does nothing, so the event doesn't fire. In 1.x, only that menu item fired it, and the chat didn't wait for it. Now the chat waits for its handlers. Set `cancel` to `true` to keep the panel closed; `open()` resolves. A handler that throws keeps the panel closed, and `open()` rejects with the value you threw. When `history.startClosed` is off, the panel still shows by itself once the chat is wide enough for the sidebar. That follows the layout, so the event doesn't fire for it.

### What to do

- Replace `cancelViewChange = true` with `cancel = true` in `view:pre:change`.
- To change the view, edit `newViewState` in `view:pre:change`, not in `view:change`.
- To undo a change after it happens, call `changeView` again from your `view:change` handler.
- Move work the chat must finish before the view changes, such as a closing animation, into `view:pre:change`.
- Check that your `historyPanel:pre:open` handlers expect calls from your own `open()` code, too. Set `cancel` to keep the panel closed, and throw only for a real error.

### Before (1.x)

```ts
import {
  BusEventType,
  type BusEventViewChange,
  type ChatInstance,
} from '@carbon/ai-chat';

// Your own check. It resolves to true when the user may close the chat now.
declare function mayClose(): Promise<boolean>;

function confirmBeforeClosing(instance: ChatInstance) {
  instance.on({
    type: BusEventType.VIEW_CHANGE,
    handler: async (event: BusEventViewChange) => {
      if (!event.newViewState.mainWindow && !(await mayClose())) {
        // 1.x: put the open window back after it closed.
        event.cancelViewChange = true;
      }
    },
  });
}
```

### After (2.0)

```ts
import {
  BusEventType,
  type BusEventViewPreChange,
  type ChatInstance,
} from '@carbon/ai-chat';

// Your own check. It resolves to true when the user may close the chat now.
declare function mayClose(): Promise<boolean>;

function confirmBeforeClosing(instance: ChatInstance) {
  instance.on({
    type: BusEventType.VIEW_PRE_CHANGE,
    handler: async (event: BusEventViewPreChange) => {
      if (!event.newViewState.mainWindow && !(await mayClose())) {
        // The chat waits for this, and the window never closes.
        event.cancel = true;
      }
    },
  });
}
```
