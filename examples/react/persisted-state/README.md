# Persisted state

`ChatCustomElement` that keeps the chat's state across a page reload: the page saves what `persistedState.onStateChange` reports and passes it back as `persistedState.initialState`.

## What this example shows

- Saving the value `onStateChange` reports, whole, and passing it back as `initialState` when the chat mounts.
- An accepted disclaimer that stays accepted after a reload.
- A window the user closed that stays closed after a reload.
- The home screen flags, `homeScreenState` and `hasSentNonWelcomeMessage`, saved with the rest. The saved state holds no messages, so after a reload the chat opens on its home screen again.
- Reading the saved value each time the chat mounts, not once at page load, so a later mount gets the latest value.
- Tagging the saved value with `VERSION` and dropping a value that another release of `@carbon/ai-chat` saved, prereleases included.
- One storage key per chat, in `sessionStorage`, with a `try`/`catch` for frames that block storage.

## When to use this pattern

- You want a reload to keep the chat's session state: the open window, the accepted disclaimer, the home screen flags, and a live agent chat. With `persistedState` set, the page is the one place that saves it.
- You need a template for storing the chat's state in `sessionStorage` (one tab), `localStorage` (shared across tabs), or your own back end (follows the user to another device). A back end read is asynchronous, so finish it before you mount the chat.
- The saved state holds no messages. To bring the conversation back after a reload, also load it through `messaging.customLoadHistory`.

## APIs and props demonstrated

| Symbol | Package / kind | Role in this example |
| --- | --- | --- |
| `ChatCustomElement` | `@carbon/ai-chat` component | Mounts the chat UI. |
| `PublicConfig` | `@carbon/ai-chat` type | Types the config. |
| `persistedState.initialState` | config prop | The saved state the chat boots from. |
| `persistedState.onStateChange` | config prop | Called with the whole state on each change, for the page to save. |
| `PersistableState` | `@carbon/ai-chat` type | The value the page saves and passes back. |
| `VERSION` | `@carbon/ai-chat` constant | The running release, saved with the state so another release's value is dropped. |
| `disclaimer` | config prop | Turns on the disclaimer whose acceptance is saved. |
| `homescreen` | config prop | Turns on the home screen, whose flags are saved. |
| `messaging.customSendMessage` | config prop | Mock back end. |
| `layout.showFrame` | config prop | Disables the built-in frame. |
| `openChatByDefault` | config prop | Opens the chat on the first visit. |

## Run it

**Prerequisite — build the core packages first.** Examples consume the built output of `@carbon/ai-chat-components` and `@carbon/ai-chat`; without this step the dev server fails with missing-module errors. Rebuild whenever you change anything under `packages/`.

From the repository root:

```bash
npm install
npm run build --workspace=@carbon/ai-chat-components
npm run build --workspace=@carbon/ai-chat

npm run start --workspace=@carbon/ai-chat-examples-react-persisted-state
```

See [../README.md](../README.md) for the full setup walkthrough.
