---
title: The chat no longer saves session state on its own
summary: Save the value onStateChange gives you and pass it back as initialState, or a reload starts a fresh session.
issues: [3215]
items:
  - key: persistedState
    kind: config
    change: behavior
    detection: silent
  - key: readCarbonChatSession
    kind: symbol
    change: removed
    detection: runtime
  - key: ServiceDeskCallback.updatePersistedState
    kind: symbol
    change: behavior
    detection: silent
  - key: ServiceDeskFactoryParameters.persistedState
    kind: symbol
    change: behavior
    detection: silent
---

### Who is affected

Hosts that don't set `persistedState`. In 1.x the chat kept its session state in the browser's `sessionStorage`, one copy per tab and namespace. A reload kept the window open or closed, the accepted disclaimer, the home screen, and a live agent chat. In 2.0.0 the chat reads and writes no browser storage. Without `persistedState`, a reload starts a fresh session, and a live agent chat doesn't reconnect. Nothing warns about it.

Hosts that call `readCarbonChatSession`. It's removed. A TypeScript build fails on the import, and a bundler fails or warns. A page that loads modules without a bundler fails when it runs.

Service desk integrations that save state with `updatePersistedState`. The chat still keeps that state, in `humanAgentState.serviceDeskState`, and still hands it to your factory as `persistedState`. It survives a reload only when the host saves it.

Hosts that already set `initialState` or `onStateChange` need no change: either one already turned the built-in storage off.

### What to do

Save the whole value that {@link PersistedStateConfig.onStateChange | onStateChange} gives you. Pass it back as {@link PersistedStateConfig.initialState | initialState} when the chat mounts. Read your copy each time the chat mounts, not once at page load, so a later mount gets the latest value.

To match 1.x, keep it in `sessionStorage` under your own key, one key per chat. Save the `VERSION` export with it, and drop a value that another version of `@carbon/ai-chat` saved. Where you called `readCarbonChatSession`, read your own copy.

The persisted state example ([React](https://github.com/carbon-design-system/carbon-ai-chat/tree/next/examples/react/persisted-state), [web components](https://github.com/carbon-design-system/carbon-ai-chat/tree/next/examples/web-components/persisted-state)) shows the whole recipe. The human agent example ([React](https://github.com/carbon-design-system/carbon-ai-chat/tree/next/examples/react/human-agent), [web components](https://github.com/carbon-design-system/carbon-ai-chat/tree/next/examples/web-components/human-agent)) adds a live agent chat that reconnects after a reload. See [Session state persistence](../../../StatePersistence.md) for the rules.

### Before (1.x)

```ts
import { readCarbonChatSession } from '@carbon/ai-chat';

// The chat saved its own state; this read it before the chat loaded.
const wasOpen = readCarbonChatSession()?.viewState.mainWindow === true;
```

### After (2.0)

```ts
import type { PersistableState, PublicConfig } from '@carbon/ai-chat';
import { VERSION } from '@carbon/ai-chat';

const KEY = 'my-app-chat-state';

function loadChatState(): PersistableState | undefined {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    if (saved?.version === VERSION) {
      return saved.state;
    }
    sessionStorage.removeItem(KEY);
  } catch {
    // Storage is blocked, or the value is unreadable: start fresh.
  }
  return undefined;
}

function saveChatState(state: PersistableState) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ version: VERSION, state }));
  } catch {
    // Storage is blocked: the next reload starts fresh.
  }
}

// Where you called readCarbonChatSession before the chat loads.
const wasOpen = loadChatState()?.viewState.mainWindow === true;

// Call this each time the chat mounts, so a later mount gets the latest value.
function chatConfig(): PublicConfig {
  return {
    persistedState: {
      initialState: loadChatState(),
      onStateChange: saveChatState,
    },
  };
}
```
