---
title: The chat instance has no getState method
summary: Read the current state with instance.state.get().
issues: [2364]
items:
  - key: ChatInstance.getState
    kind: symbol
    change: removed
    detection: runtime
    replacement: [ChatInstance.state]
---

### Who is affected

Hosts that call `instance.getState()`. A TypeScript host gets a build error. In JavaScript, the call throws because the method no longer exists.

### What to do

Call `get()` on {@link ChatInstance.state}. It returns the same frozen {@link PublicChatState}. One difference: while the chat runs your state listeners, `get()` returns the state it's delivering. If your listener changes state, the chat calls it again with the new state.

### Before (1.x)

```ts
const { isOpen } = instance.getState().customPanels.history;
```

### After (2.0)

```ts
const { isOpen } = instance.state.get().customPanels.history;
```
