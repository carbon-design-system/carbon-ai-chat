---
title: Session state persistence
---

## Overview

Carbon AI Chat keeps a small amount of session state: which views are open, whether the user accepted the disclaimer, the home screen, the in-progress human-agent connection, and similar UI flags. The chat saves none of it on its own. It reads and writes no `sessionStorage`, no `localStorage`, and no cookie.

Set {@link PublicConfig.persistedState | persisted state} to keep that state across a page reload. You boot the chat from state you saved, and receive every change so you can save it wherever you like: `sessionStorage`, `localStorage`, your own backend, or cross-device sync. Without it, each reload starts a fresh session.

This saves only the session and UI state that {@link PersistableState} describes, not conversation messages, which load through [Conversation history](./CustomHistory.md) instead.

The persisted state example ([React](https://github.com/carbon-design-system/carbon-ai-chat/tree/next/examples/react/persisted-state), [web components](https://github.com/carbon-design-system/carbon-ai-chat/tree/next/examples/web-components/persisted-state)) shows the whole recipe below. The human agent example ([React](https://github.com/carbon-design-system/carbon-ai-chat/tree/next/examples/react/human-agent), [web components](https://github.com/carbon-design-system/carbon-ai-chat/tree/next/examples/web-components/human-agent)) adds a live agent chat that reconnects after a reload.

## What is persisted

{@link PersistableState} is the value passed to and from your storage. Treat a saved value as an opaque blob: store the whole thing and hand it back unchanged. It carries session and UI state such as disclaimer acceptance, home-screen state, and the part of the human-agent connection needed to reconnect after a reload. It never contains conversation message text.

You can also build a value yourself, with only the fields you want to set. See [How the chat fills the rest](#how-the-chat-fills-the-rest).

## Save and restore

Set {@link PersistedStateConfig.onStateChange | onStateChange} to receive changes to store, and {@link PersistedStateConfig.initialState | initialState} to boot from what you stored.

```ts
import { PersistableState, PublicConfig, VERSION } from '@carbon/ai-chat';

// One key per chat. Give each namespace on the page its own key.
const KEY = 'my-app-chat-state';

function loadChatState(): PersistableState | undefined {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    // Drop a value that another version of the library saved.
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

// Build the config each time the chat mounts, so a later mount gets the latest value.
function chatConfig(): PublicConfig {
  return {
    persistedState: {
      initialState: loadChatState(),
      onStateChange: saveChatState,
    },
  };
}
```

- {@link PersistedStateConfig.onStateChange | onStateChange} is called with the complete {@link PersistableState} whenever that state changes, but skips transient changes such as input text. Store the value verbatim.
- {@link PersistedStateConfig.initialState | initialState} is read once, when the chat boots. It's synchronous, so resolve any asynchronous load, such as a fetch from your backend, before you build the chat and pass the resolved value. Omit it to start a fresh session.
- Read your copy each time the chat mounts, not once at page load. A value read at page load is stale by the time a later mount boots.
- Save the `VERSION` export with the value, and drop a value whose version differs. The shape of {@link PersistableState} can change between releases.

`sessionStorage` keeps one copy per tab, as 1.x did, and closing the tab clears it. `localStorage` shares the value across tabs and keeps it after the tab closes, including what your service desk saved, so check your consent rules before you choose it. A backend follows the user to another device.

## Reconnect a live agent chat

The saved value includes `humanAgentState`: whether an agent chat was live, and what your service desk saved through {@link ServiceDeskCallback.updatePersistedState}. When the chat boots from a value with a live agent chat, it calls {@link ServiceDesk.reconnect}, and your factory gets the desk's saved state as {@link ServiceDeskFactoryParameters.persistedState}. Without a saved value, the agent chat doesn't reconnect, and your service desk isn't told the user left.

## Read state before the chat loads

To decide something before the chat loads, such as whether to load the chat bundle at all, read your own copy. For example, `loadChatState()?.viewState.mainWindow` says whether the window was open.

## How the chat fills the rest

{@link PersistedStateConfig.initialState | initialState} can be partial. The chat boots each field on its own:

- A field you give wins over config.
- A field you leave out comes from config, if config has a setting for it. Otherwise the chat uses its default.

Today {@link PublicConfig.openChatByDefault | openChatByDefault} is the only config setting that fills a saved field. It fills `viewState`. So leave out `viewState`, and `openChatByDefault` opens the main window. Give it, and the chat opens to your view instead. A value saved from `onStateChange` always has `viewState`, so it reopens where it was.

```ts
import { PublicConfig } from '@carbon/ai-chat';

const config: PublicConfig = {
  openChatByDefault: true,
  persistedState: {
    // No viewState, so openChatByDefault still opens the main window.
    initialState: {
      disclaimersAccepted: { [window.location.hostname]: true },
    },
  },
};
```

Give an object field, such as `homeScreenState`, whole. The chat uses each field you give as it is.

When the main window opens at load, the {@link BusEventType.VIEW_PRE_CHANGE | view:pre:change} and {@link BusEventType.VIEW_CHANGE | view:change} events say why in `mainWindowOpenReason`: {@link MainWindowOpenReason.INITIAL_STATE} for your `viewState`, or {@link MainWindowOpenReason.OPEN_BY_DEFAULT} for `openChatByDefault`.

### A remount that keeps the chat

A mount that gets back a chat that's still running, such as a remount with {@link LifecycleConfig.reuseInstance | reuseInstance} on, isn't a boot. It ignores its own `initialState` and `openChatByDefault`. The chat keeps its own state and reopens the view the earlier mount had, with {@link MainWindowOpenReason.SESSION_HISTORY}. To start over, for example when a different user signs in, see [Keeping a chat through a remount](./Lifecycle.md).

## Do not drop fields

When you save a value, round-trip the whole {@link PersistableState}. A field you leave out boots at its default, not at what the user had, so storing only part of it makes the reload regress:

- Dropping `disclaimersAccepted` re-prompts the disclaimer on every reload and blocks messages until the user accepts again.
- Dropping `humanAgentState` stops an in-progress human-agent conversation from reconnecting.
- Dropping `hasSentNonWelcomeMessage` can skip the announcement when the home screen closes. This field does not control welcome messages.

Store the value verbatim to avoid all of these.

## Related

- [Keeping a chat through a remount](./Lifecycle.md) — clear saved session state when the chat is removed for good, such as on logout.
- [Conversation history](./CustomHistory.md) — save and restore the conversation messages, which are separate from session state.
- [Server communication](./CustomServer.md) — connect the chat to your own backend.
