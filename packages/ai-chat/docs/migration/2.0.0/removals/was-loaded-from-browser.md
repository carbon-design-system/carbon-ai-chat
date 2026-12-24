---
title: The browser-restore flag is no longer in state
summary: Track whether you passed a saved value yourself.
issues: [2970]
items:
  - key: PublicChatState.wasLoadedFromBrowser
    kind: symbol
    change: removed
    detection: silent
  - key: PersistedState.wasLoadedFromBrowser
    kind: symbol
    change: removed
    detection: silent
---

### Who is affected

Hosts that read `wasLoadedFromBrowser` to tell a restored session from a new one. A TypeScript host gets a build error. In JavaScript, the field reads `undefined`, so a check such as `if (state.wasLoadedFromBrowser)` is always false.

In 1.x the flag was also true for any `initialState` you passed, so it couldn't tell a saved session from defaults you built.

### What to do

- The chat restores a session only from the {@link PersistedStateConfig.initialState} you pass. Save the chat's state from {@link PersistedStateConfig.onStateChange} and pass it back as `initialState`. You already know whether you passed a saved value, so keep that answer yourself.
- To learn why the main window opened at load, read `mainWindowOpenReason` on the {@link BusEventType.VIEW_CHANGE} event. See [Chat instance and state](../../../Migration-2.0.0-session.md).

### Before (1.x)

```ts
const restored = instance.state.get().wasLoadedFromBrowser;
```

### After (2.0)

```ts
// `loadSavedState` is your own code: it returns what onStateChange gave you.
const saved = loadSavedState();
const restored = saved !== undefined;
// Pass `saved` as persistedState.initialState.
```
