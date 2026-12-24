---
title: A panel that covers another doesn't close it
summary: Stop relying on a cover to close the history panel or reset the custom panel, and close the history panel yourself where a switch should hide it.
issues: [3072]
items:
  - key: PublicHistoryPanelState.isOpen
    kind: symbol
    change: behavior
    detection: silent
  - key: DefaultCustomPanelConfigOptions
    kind: symbol
    change: behavior
    detection: silent
---

### Who is affected

Hosts that use the custom panel or the history panel inside the chat, while another panel can open over it. A panel covers another when it opens on top of it, such as the error panel, the loading panel, or a screen share request. In particular, hosts that:

- Show the loading panel with `updateIsChatLoadingCounter` while they switch conversations from the history panel, and expect the history panel to close.
- Clean up custom panel content on `customPanel:close`, or set it up on `customPanel:open`.

Nothing warns you. Your code still compiles and runs.

### What changed

In 1.x, a cover acted like a close for the panel under it. In 2.0, a cover only hides it.

- **The custom panel** keeps its title, header, frame, and callbacks, such as `onClickBack`. It fires no `customPanel` events when it's covered or shows again. In 1.x, a cover fired `customPanel:pre:close` and `customPanel:close`, put back the default options, and fired the open events when the cover closed.
- **The history panel** stays open under a cover, so `customPanels.history.isOpen` stays `true` and the panel shows again when the cover closes. In 1.x, a cover closed it for good.
- **`customPanels.default.isOpen`** doesn't change for a cover, as in 1.x.

A panel you close while it's covered now resets its options and fires `customPanel:close` right away. A panel you open under a cover fires `customPanel:open` right away. The panel that covers yours can still move focus and announce itself.

### What to do

- If you switch conversations while the loading panel shows, close the history panel yourself where the switch should hide it, as [Custom history](../../../CustomHistory.md) shows.
- Keep your custom panel's content through a cover. Clean it up on `customPanel:close`, which now means a real close.

### Before (1.x)

```ts
import type { ChatInstance, HistoryItem } from '@carbon/ai-chat';

async function switchConversation(
  instance: ChatInstance,
  history: HistoryItem[]
) {
  instance.updateIsChatLoadingCounter('increase');
  try {
    await instance.messaging.clearConversation();
    await instance.messaging.insertHistory(history);
    // 1.x: the loading panel closed the history panel on a phone.
  } finally {
    instance.updateIsChatLoadingCounter('decrease');
  }
}
```

### After (2.0)

```ts
import {
  PanelType,
  type ChatInstance,
  type HistoryItem,
} from '@carbon/ai-chat';

async function switchConversation(
  instance: ChatInstance,
  history: HistoryItem[]
) {
  instance.updateIsChatLoadingCounter('increase');
  try {
    await instance.messaging.clearConversation();
    await instance.messaging.insertHistory(history);
    // The loading panel leaves the history panel open. Close it on a phone.
    if (instance.getState().customPanels.history.isMobile) {
      await instance.customPanels.getPanel(PanelType.HISTORY).close();
    }
  } finally {
    instance.updateIsChatLoadingCounter('decrease');
  }
}
```
