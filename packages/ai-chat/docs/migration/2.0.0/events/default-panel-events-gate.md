---
title: Default panel events gate in open and close
summary: Set cancel in customPanel:pre:open or customPanel:pre:close to keep the panel as it is, and expect the pre events to run before the panel changes.
issues: [2847, 2969, 3072]
items:
  - key: BusEventType.CUSTOM_PANEL_PRE_OPEN
    kind: event
    change: behavior
    detection: silent
    aliases: ['customPanel:pre:open']
  - key: BusEventType.CUSTOM_PANEL_OPEN
    kind: event
    change: behavior
    detection: silent
    aliases: ['customPanel:open']
  - key: BusEventType.CUSTOM_PANEL_PRE_CLOSE
    kind: event
    change: behavior
    detection: silent
    aliases: ['customPanel:pre:close']
  - key: BusEventType.CUSTOM_PANEL_CLOSE
    kind: event
    change: behavior
    detection: silent
    aliases: ['customPanel:close']
  - key: CustomPanelConfigOptions.onClickBack
    kind: symbol
    change: behavior
    detection: silent
---

### Who is affected

Hosts that listen for the default custom panel's events, or pass `onClickBack`. In particular, hosts whose handlers:

- Read `customPanels.default.isOpen` in a pre event and expect the new value.
- Throw in a pre event and expect the panel to change anyway.
- Clean up on `customPanel:close` or set up on `customPanel:open` when another panel covers the custom panel and closes again.
- Count on `customPanel:close` meaning the conversation restarted.

Nothing warns you. Your code still compiles and runs.

### What changed

**The pre events run in `open()` and `close()`, before the panel changes.** In 1.x they fired as the panel started to draw, after `isOpen` had already changed, and the chat didn't wait for them. In 2.0, `customPanel:pre:open` runs while `customPanels.default.isOpen` still reads `false`, and `customPanel:pre:close` while it reads `true`. The chat waits for each handler, and the call resolves after them.

**The pre events can stop the change.** Set `cancel` to `true`, now or after an `await`. The panel stays as it was, with its options, the matching post event doesn't fire, and the call resolves with no error. A handler that throws or rejects stops the change the same way, and the call rejects with the value you threw.

**The back button goes through the same check.** In 1.x it closed the panel without `customPanel:pre:close` getting a say. In 2.0 a canceled or failed `customPanel:pre:close` keeps the panel open, and `onClickBack` isn't called. When the panel closes, `onClickBack` runs after the close, as before.

**The post events fire once per real open or close.** `customPanel:open` and `customPanel:close` still fire when the panel finishes drawing. With nothing to draw, they fire as soon as the panel changes: while the chat window is closed, with `disableAnimation`, or while another panel covers the custom panel. The chat doesn't wait for their handlers. A panel that covers the custom panel, such as the error panel, fires none of the four events. See [Panels and workspace](../../../Migration-2.0.0-panels.md).

**A restart or a clear closes the panel with both events.** `customPanel:pre:close` fires, but the chat ignores `cancel` and waits at most 5 seconds for its handlers. Then the panel closes and `customPanel:close` fires. `clearConversation` does this too, though it fires no restart events. Destroying the chat fires neither.

### What to do

- To keep the panel as it is on purpose, set `cancel` in the pre event. Throw only for a real error.
- Read the new state in `customPanel:open` or `customPanel:close`, not in the pre events.
- Don't treat `customPanel:close` as a restart. Listen for `restartConversation` for that.

### Before (1.x)

```ts
import { BusEventType, type ChatInstance } from '@carbon/ai-chat';

function trackPanel(instance: ChatInstance) {
  instance.on({
    type: BusEventType.CUSTOM_PANEL_PRE_CLOSE,
    handler: () => {
      // 1.x: the panel was already closing, and isOpen read false.
      console.log(instance.getState().customPanels.default.isOpen);
    },
  });
}
```

### After (2.0)

```ts
import {
  BusEventType,
  type BusEventCustomPanelPreClose,
  type ChatInstance,
} from '@carbon/ai-chat';

// Your own check. It's true while the user has unsaved changes in the panel.
declare function hasUnsavedChanges(): boolean;

function keepUnsavedPanelOpen(instance: ChatInstance) {
  instance.on({
    type: BusEventType.CUSTOM_PANEL_PRE_CLOSE,
    handler: (event: BusEventCustomPanelPreClose) => {
      // The panel is still open here. A restart or a clear ignores cancel.
      if (hasUnsavedChanges()) {
        event.cancel = true;
      }
    },
  });
}
```
