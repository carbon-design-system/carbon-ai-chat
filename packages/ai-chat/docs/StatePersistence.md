---
title: Session state persistence
---

## Overview

Carbon AI Chat keeps a small amount of session state, so a page reload restores where the user left off. This state covers which views are open, whether the user accepted the disclaimer, the in-progress human-agent connection, and similar UI flags. By default it lives in the browser's `sessionStorage`.

Set {@link PublicConfig.persistedState | persisted state} to take over that storage yourself. You boot the chat from state you supply, then receive every change so you can save it wherever you like: your own backend, `localStorage`, or cross-device sync. This saves only the session and UI state that {@link PersistableState} describes, not conversation messages, which load through [Conversation history](./CustomHistory.md) instead.

> **Note**: When you don't set {@link PublicConfig.persistedState | persisted state}, the chat keeps using `sessionStorage` as before. The override is opt-in, so it doesn't change the default behavior.

## What is persisted

{@link PersistableState} is the value passed to and from your storage. Treat a saved value as an opaque blob: store the whole thing and hand it back unchanged. It carries session and UI state such as disclaimer acceptance, home-screen state, and the part of the human-agent connection needed to reconnect after a reload. It never contains conversation message text.

You can also build a value yourself, with only the fields you want to set. See [How the chat fills the rest](#how-the-chat-fills-the-rest).

## Providing your own storage

Set {@link PersistedStateConfig.initialState | initialState} to boot from stored state, and {@link PersistedStateConfig.onStateChange | onStateChange} to receive changes to store.

```ts
import { PersistableState, PublicConfig } from '@carbon/ai-chat';

// readFromMyStore / writeToMyStore are stand-ins for your own storage.
const config: PublicConfig = {
  persistedState: {
    initialState: readFromMyStore(),
    onStateChange: (state: PersistableState) => {
      writeToMyStore(state);
    },
  },
};
```

- {@link PersistedStateConfig.initialState | initialState} replaces the `sessionStorage` read at startup. It's synchronous, so resolve any asynchronous load, such as a fetch from your backend, before you build the chat and pass the resolved value. Omit it to start a fresh session.
- {@link PersistedStateConfig.onStateChange | onStateChange} replaces the `sessionStorage` write. The chat calls it with the complete {@link PersistableState} whenever that state differs from the last value you have, but skips transient changes such as input text. Store the value verbatim.

Setting either field turns off the internal `sessionStorage` completely, so the chat no longer reads, writes, or clears it.

## When the chat calls onStateChange

The chat calls {@link PersistedStateConfig.onStateChange | onStateChange} when its state differs from the last value you have. That's the `initialState` you passed, then the last value it gave you.

At boot, it waits until the first view change settles: the change is made, a `view:pre:change` handler cancels it, or it fails. Then it calls you once if the state differs, before {@link ChatContainerProps.onAfterRender | onAfterRender}. A change you make before then, such as a message you add in {@link ChatContainerProps.onBeforeRender | onBeforeRender}, is part of that call.

| At boot | `onStateChange` |
| --- | --- |
| You pass no `initialState` | One call, with the whole state |
| You pass part of a value | One call, with the whole state |
| You pass a whole saved value, and the chat boots as it says | No call |
| A remount gets back the running chat, with the view it had | No call, unless the launcher's call to action was still pending |

After boot, the chat calls you once for each change.

A first view change that never settles, such as a `view:pre:change` handler that never resolves, means no call for that mount's changes. A destroy still reports the cleared value.

### After destroy

When the chat is removed with {@link LifecycleConfig.onUnmount | onUnmount} set to `'destroy'`, it clears the session and calls `onStateChange` one last time with the cleared value. Save it as you would any other value. Its view is the one a new chat with your config opens to, so the next boot from it looks like a new chat: with {@link PublicConfig.openChatByDefault | openChatByDefault} on, the main window opens.

## How the chat fills the rest

{@link PersistedStateConfig.initialState | initialState} can be partial. The chat boots each field on its own:

- A field you give wins over config.
- A field you leave out comes from config, if config has a setting for it. Otherwise the chat uses its default.

Today {@link PublicConfig.openChatByDefault | openChatByDefault} is the only config setting that fills a saved field. It fills `viewState`. So leave out `viewState`, and `openChatByDefault` opens the main window. Give it, and the chat opens to your view instead. A value saved from `sessionStorage` always has `viewState`, so it reopens where it was.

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

Object fields such as `homeScreenState` aren't partial: give each one whole.

When the main window opens at load, the {@link BusEventType.VIEW_PRE_CHANGE | view:pre:change} and {@link BusEventType.VIEW_CHANGE | view:change} events say why in `mainWindowOpenReason`: {@link MainWindowOpenReason.INITIAL_STATE} for your `viewState`, {@link MainWindowOpenReason.SESSION_HISTORY} for `sessionStorage`, or {@link MainWindowOpenReason.OPEN_BY_DEFAULT} for `openChatByDefault`.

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
