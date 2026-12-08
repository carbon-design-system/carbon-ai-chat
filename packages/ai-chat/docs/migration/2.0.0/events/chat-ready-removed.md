---
title: The chat:ready event is removed
summary: Read state.isHistoryLoaded to know when the chat has loaded, and use onAfterRender for work after the chat renders.
issues: [2824]
items:
  - key: BusEventType.CHAT_READY
    kind: event
    change: removed
    detection: silent
    aliases: ['chat:ready']
  - key: BusEventChatReady
    kind: symbol
    change: removed
    detection: compile
---

### Who is affected

Hosts that listen for `chat:ready`. A TypeScript host that names `BusEventType.CHAT_READY` or `BusEventChatReady` gets a build error. A host that listens for the string `'chat:ready'` gets no error, and its handler never runs.

In 1.x, `chat:ready` fired when the chat finished loading history and the welcome message: on the main window's first open, not when the chat mounted, again after each restart, and even when the load failed. Sends made during the load waited for its handlers to settle.

### What to do

Pick the replacement for what your handler waited for:

- **The chat has loaded and the user can send.** Read {@link ChatSDKState.isHistoryLoaded | state.isHistoryLoaded}, and watch it with `instance.state.select()`. It turns `true` when a load ends, failed loads included, and `false` again during a restart until the new welcome loads.
- **The restored messages are in the conversation.** Listen for the `history:load` event.
- **The chat has rendered.** Use the `onAfterRender` callback of `ChatContainer`, `ChatCustomElement`, or the web components.

To load before the user opens the chat, call {@link ChatSDKInstanceMessaging.loadHistory | messaging.loadHistory()}.

### Before (1.x)

```ts
import { BusEventType } from '@carbon/ai-chat';

instance.on({
  type: BusEventType.CHAT_READY,
  handler: () => {
    showTour();
  },
});
```

### After (2.0)

```ts
const stop = instance.state.select(
  (state) => state.isHistoryLoaded,
  (isHistoryLoaded) => {
    if (isHistoryLoaded) {
      showTour();
    }
  }
);
```
