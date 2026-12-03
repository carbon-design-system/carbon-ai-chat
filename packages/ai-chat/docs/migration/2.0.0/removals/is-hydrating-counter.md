---
title: The hydrating counter is no longer in public state
summary: Check status for loading, and count your own loading calls if you make them.
issues: [2364]
items:
  - key: PublicChatState.isHydratingCounter
    kind: symbol
    change: removed
    detection: silent
    replacement: [ChatSDKState.status]
---

### Who is affected

Hosts that read `isHydratingCounter` to tell whether the chat is loading. A TypeScript host gets a build error. In JavaScript, the field reads `undefined`, so a check such as `isHydratingCounter > 0` is always false.

### What to do

Check whether {@link ChatSDKState.status} is `"loading"`. That covers the chat's own loading. It doesn't follow {@link ChatInstance.updateIsChatLoadingCounter}: if you call it, keep your own count. The full-screen loading panel still follows both.

### Before (1.x)

```ts
const loading = instance.getState().isHydratingCounter > 0;
```

### After (2.0)

```ts
const loading = instance.state.get().status === 'loading';
```
