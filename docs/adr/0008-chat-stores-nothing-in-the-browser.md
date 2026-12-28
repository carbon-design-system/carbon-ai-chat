---
status: accepted
date: 2026-12-07
feedback-by: 2026-12-18
discussion: https://github.com/carbon-design-system/carbon-ai-chat/discussions/3259
epic: https://github.com/carbon-design-system/carbon-ai-chat/issues/3215
supersedes: 0002
superseded-by:
---

# ADR-0008: Ship a headless SDK, and keep no chat state in the browser

## Summary

**Problem.** In 1.x the chat saves part of each session in the browser on its own: whether the window was open, the accepted disclaimer, the home screen, and enough of a live agent chat to reconnect. You don't choose where that copy lives or how long it lasts. It lasts for one tab, and a library update throws it away. A host that saves its own copy turns it off, and the headless SDK won't have one at all. So whether a reload brings the chat back depends on a setting many hosts never knew they skipped.

**Proposal.** In 2.0.0 the chat writes nothing to the browser on its own. A reload keeps what you save from `persistedState.onStateChange` and pass back as `persistedState.initialState`, and nothing else. `readCarbonChatSession` goes. A new `VERSION` export lets you drop a value that another release saved. This record replaces [ADR-0002](0002-headless-sdk.md), which decided the headless SDK. It reverses one point of it, that the prebuilt chat keeps its own copy, and restates the rest.

**Feedback wanted.**

- Does your app count on a reload keeping the chat open, or reconnecting a live agent chat, without setting `persistedState`? That stops working in 2.0.0 with no error.
- Development builds log one notice when `persistedState` is unset, and production logs nothing. Is that enough?
- The example keeps the saved value per tab (`sessionStorage`), as 1.x did. Would your app rather share it across tabs (`localStorage`)?

## Motivation

### A reload behaves two ways

Whether a reload brings the chat back depends on a setting most hosts never chose. Leave persisted state unset, and the prebuilt chat (`ChatContainer`, `ChatCustomElement`, or the web components) keeps a hidden copy of its session in the tab. A reload brings the window, the disclaimer, and an agent chat back. Set it, and that copy turns off and yours takes over. The headless SDK, once it ships, keeps nothing. Hosts have to learn which case they're in before they can reason about a reload, and the tests and docs have to cover each one.

### The hidden copy is the least useful one

It holds no messages, so a host already restores the transcript itself, through `messaging.customLoadHistory`. It lives in one tab, so a second tab starts fresh. It can't follow a user to another device. A new library version wipes it, so each upgrade starts every user over. And because it is on by default, a host can depend on it without knowing it exists. That last point matters most for teams that reconnect live agent chats: their reconnect works only because of storage they never set up.

### 2.0.0 is the release that can change it

Removing the default is a silent break, so it waits for a major release. Every replacement but one ships in 1.x today: `persistedState`, its two callbacks, and the agent reconnect they carry. `VERSION` is new in 2.0.0, so a 1.x host that switches early keys its saved value on something else, such as its own build ID.

## Proposal

What a host writes to keep the chat across a reload:

```ts
// 2.0.0 and later: VERSION is new in 2.0.0.
import { VERSION } from '@carbon/ai-chat';
import type { ChatUIConfig, PersistableState } from '@carbon/ai-chat';

// One key per chat. Give each namespace on the page its own key.
const KEY = 'my-app-chat-state';

function loadChatState(): PersistableState | undefined {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    if (saved?.version === VERSION) {
      return saved.state;
    }
    // Another release saved this value, or nothing was saved: start fresh.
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
function chatConfig(): ChatUIConfig {
  return {
    persistedState: {
      initialState: loadChatState(),
      onStateChange: saveChatState,
    },
  };
}
```

Where you store the value is yours: `sessionStorage` matches 1.x, `localStorage` shares it across tabs, and your backend follows the user. Store the whole value. It carries the agent connection, including what your service desk saved, so a live agent chat reconnects after the reload.

In development builds, a chat with no `persistedState` logs one notice per page, prefixed `[Chat dev]`, saying a reload starts a new session. Production builds log nothing, so a host that wants a fresh session on each reload ships no noise.

### Reference: what the chat stores

| Entry point | 1.x | 2.0.0 |
| --- | --- | --- |
| `ChatContainer`, `ChatCustomElement`, web components, no `persistedState` | One copy per tab and namespace in `sessionStorage` | Nothing. A reload starts a fresh session |
| The same, with `persistedState` | Nothing. Boots from `initialState`, reports to `onStateChange` | Unchanged |
| The headless SDK (`createChatSDK`, once published) | Not public | Nothing. It saves only the agent connection, through `humanAgentState` |

The chat reads and writes no `sessionStorage`, no `localStorage`, and no cookie, whichever entry point you use. It reads `initialState` once, when it boots; changing it on a running chat does nothing. It calls `onStateChange` after each change to the saved values, and not for a change that leaves them equal. Setting only one of the two is allowed: the other is simply not used.

### Reference: the version export

```ts
/**
 * The version of `@carbon/ai-chat` running on the page, such as `2.0.0` or `2.0.0-alpha.3`.
 * It's the full version, prerelease included. Save it with your copy of the chat's state,
 * and drop a saved value whose version differs, because the saved state's shape can
 * change between releases.
 *
 * `PublicChatState.version` stays as it is: the release without a prerelease suffix.
 */
export const VERSION: string;
```

### Reference: what's removed

- **`readCarbonChatSession`** is no longer exported. It read the hidden copy before the chat loaded. Read your own copy instead.
- **The built-in storage** goes from the prebuilt chat. `lifecycle.onUnmount: 'destroy'` still reports the cleared state to `onStateChange`; there's no other copy to clear. (2.0.0 also removes `ChatInstance.destroySession()`, in a separate change.)
- **`PersistedState` and `PersistableState` stay**, with a few fields changed. The ones for the launcher and its unread indicator go, and a new one records an agent transfer. Also staying are `ServiceDeskCallback.updatePersistedState` and the `persistedState` your service desk factory receives. The desk's state lives in `humanAgentState.serviceDeskState`, and survives a reload when you save it.

### Reference: what carries over from ADR-0002

This record replaces ADR-0002, which decided the headless SDK. Its decision stands, with three changes. Its storage section said the prebuilt chat keeps its own `sessionStorage` copy; in 2.0.0 it doesn't. Its type names give way to one naming rule. And its general release moves from 2.0.0 to a later 2.x minor. This record also adds two points: how the SDK behaves on a server, and who tells screen reader users about new messages. The rest, restated:

- **A headless entry point, `@carbon/ai-chat/sdk`, runs the conversation and renders nothing.** It sends, streams, loads history, runs human agent chats, and keeps state. You compose the interface from `@carbon/ai-chat-components`, your own components, or both.
- **It imports no React and no Lit.** React hosts can use the optional `useChatSDK` hook from `@carbon/ai-chat/sdk/react`. It ships in the same package, at the same version.
- **`react`, `react-dom`, and `@carbon/web-components` stay required peer dependencies** until the package's web components no longer need React.
- **The SDK runs conversations in the browser, and it's safe to import on a server.** Each `createChatSDK` call on a server gets its own conversation, which is never shared or reused. The `useChatSDK` hook renders its loading state there. The web components in `@carbon/ai-chat-components` aren't covered: load them in the browser only.
- **It ships in 2.0.0 as a preview.** What only the SDK has is tagged `@experimental` and can still change in a minor release. General release comes in a later 2.x minor.
- **`createChatSDK(config)` starts a conversation** and resolves with a handle that adds `release()`, `destroy()`, and `replaceConfig()`. Callbacks receive the conversation without those three.
- **Chat state is read through `instance.state`.** You watch one value and wake only when it changes. `getState()` and the `STATE_CHANGE` event are deprecated in 1.x and removed in 2.0.0, as are `isHydratingCounter` and `input.hasInFlightUploads`.
- **The SDK takes the conversation half of the config** and emits the conversation events. Interface options and view events stay with the prebuilt chat.
- **Exported type names follow `[Qualifier] Subject [Role]`.** The role, such as `Config` or `State`, says what the type describes. The qualifier says whose it is: `Chat` for the shared, stable contract (`ChatConfig`, `ChatInstance`, `ChatState`), `ChatUI` for the prebuilt chat's extension of a shared type (`ChatUIConfig`, `ChatUIInstance`), and `ChatSDK` for types only the SDK has, which are `@experimental` and tagged `@category SDK`. A qualified type extends its shared counterpart and never uses `Omit`. So in 2.0.0 today's `ChatInstance` becomes `ChatUIInstance`, and a codemod renames it in your code.
- **The SDK writes no text.** The prebuilt chat keeps its language pack.
- **The SDK makes no screen reader announcements, because it draws nothing.** The shared message list in `@carbon/ai-chat-components` can announce new messages, and it stays off until your app turns it on. If you leave it off, or draw your own list, your app makes the announcements. The prebuilt chat keeps announcing on its own.
- **What survives a reload is what you save.** The SDK takes `humanAgentState` and saves only the agent connection. The prebuilt chat takes `persistedState` and saves the whole session. This record makes the prebuilt chat match: nothing survives that you didn't save.

These details of ADR-0002 also change:

- **A failed history load no longer rejects `createChatSDK`.** It resolves with `state.error` set, so your app can show the error and try again with `messaging.restartConversation()`. A bad config, or a namespace already in use, still rejects.
- **`onScreenShareRequest` is for the SDK only.** The prebuilt chat always asks with its own dialog, as in 1.x.
- **`messaging.regenerate()` has no set release.** It may come in 2.0.0 or in a later 2.x minor ([#1823](https://github.com/carbon-design-system/carbon-ai-chat/issues/1823)).
- **An SDK chat and a prebuilt chat don't take over from each other.** If one mounts while the other waits out its grace window on the same namespace, the waiting chat ends and a new one starts.
- **The SDK config has no `debug` setting, and it does have `serviceDesk.skipConnectHumanAgentCard`.** The console now follows your build: errors always print, and warnings print only in development.

[ADR-0003](0003-chat-survives-remount.md) is separate and unchanged: a chat unmounted and mounted again within its grace window keeps running in memory, with no saved state involved.

## Consumer impact

### A reload starts fresh, with no error

A host that never set `persistedState` sees each reload start a new session: the window follows `openChatByDefault`, the disclaimer asks again, and the home screen shows again. A live agent chat doesn't reconnect: the new page has no agent connection, and your service desk isn't told the user left. Nothing fails to build. A development build logs one notice; production logs nothing. Add the recipe above. The `persisted-state` examples, for React and web components, show it whole, and the `human-agent` examples add the reconnect.

If you publish a service desk integration, what it saves through `updatePersistedState` comes back after a reload only when the host saves `persistedState`. Tell your users to add the recipe.

### `readCarbonChatSession` no longer exists

Before (1.x):

```ts
import { readCarbonChatSession } from '@carbon/ai-chat';

const wasOpen = readCarbonChatSession()?.viewState.mainWindow === true;
```

After (2.0.0), with `loadChatState` from the recipe:

```ts
const wasOpen = loadChatState()?.viewState.mainWindow === true;
```

A TypeScript build fails on the import, and a bundler fails or warns. A page that loads modules with no bundler fails when it runs.

Hosts that already set `initialState`, `onStateChange`, or both change nothing: either one already turned the built-in copy off.

## Drawbacks

- **Every host that wants a reload to keep state writes about twenty lines.** In 1.x it got that for free in one tab.
- **The break is quiet.** Only a development build logs a notice. A host that skips the migration guide and misses the notice finds out from users, not from its build. The 1.x docs will mark the built-in storage as going in 2.0.0, so a host can switch a release early, keying its saved value on its own build until `VERSION` arrives.

## Alternatives

- **Keep the built-in copy as the default, and let `persistedState` replace it.** This is 1.x. It keeps three behaviors and a copy hosts can't see, and teams rely on it without knowing.
- **Keep it, but off by default, behind a flag.** One rule by default, but the chat still owns storage code, tests, and a key format for a copy that holds less than a host's own would.
- **Ship the recipe as a helper** that returns a `persistedState` config backed by `sessionStorage`. One line for a host, and the library owns the version check. But the package keeps a key format and storage tests, and where the value lives goes back to being hidden.
- **Warn in every build when `persistedState` is unset.** A host that wants a fresh session on each reload would ship the warning for good. This record logs the notice in development builds only.

## Open questions

- Should the example and the migration guide default to `sessionStorage` (one tab, as 1.x did) or `localStorage` (shared across tabs)? This record proposes `sessionStorage`, so a reload behaves as it did. `localStorage` keeps the value after the tab closes, including whatever your service desk saved, so check your consent rules and what the desk stores before you choose it.

## Decision

Accepted on December 24, 2026, as proposed, with two points added on December 26: how the SDK behaves on a server, and who makes screen reader announcements. On December 28, the list of ADR-0002 details that change was added. In 2.0.0 the chat writes nothing to the browser on its own. This record replaces [ADR-0002](0002-headless-sdk.md).

The example and the migration guide use `sessionStorage`, which answers the open question. The one comment on it in the [RFC discussion](https://github.com/carbon-design-system/carbon-ai-chat/discussions/3259) agreed. It also asked for a test of the migration: reload and reconnect, then sign out and reload. The 2.0.0 work will add one.

One name changed after this was proposed: the handle's `updateConfig()` is now `replaceConfig()`.
