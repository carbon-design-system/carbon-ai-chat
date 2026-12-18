---
title: The browser-restore flag is no longer in state
summary: Track whether you passed a saved value yourself, or read the saved session before the chat boots.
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

- If you pass {@link PersistedStateConfig.initialState}, you already know whether you passed a saved value. Keep that answer yourself.
- If the chat keeps its session in `sessionStorage`, call {@link readCarbonChatSession} before the chat boots. It returns the saved session, or `null` when there's none.
- To learn why the main window opened at load, read `mainWindowOpenReason` on the {@link BusEventType.VIEW_CHANGE} event. See [Chat instance and state](../../../Migration-2.0.0-session.md).

### Before (1.x)

```ts
const restored = instance.state.get().wasLoadedFromBrowser;
```

### After (2.0)

```ts
import { readCarbonChatSession } from '@carbon/ai-chat';

// Before the chat boots.
const restored = readCarbonChatSession() !== null;
```
