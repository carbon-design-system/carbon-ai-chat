# History / Float

Chat in a small floating window that stays open, with a custom history panel slot backed by `customLoadHistory`, letting users switch between saved conversations.

## What this example shows

- Enabling the built-in history feature with `history.isOn: true` on `<cds-aichat>`.
- Keeping the chat in a small floating window with the `cds-aichat-float--open` class, open on load with the minimize button hidden.
- Supplying a `customLoadHistory` function alongside `customSendMessage` in `messaging`.
- Rendering a custom history panel into the `historyPanelElement` slot via `<history-writeable-element-example>`.
- Loading a named conversation by calling `instance.messaging.clearConversation()` followed by `instance.messaging.insertHistory()` when the slot dispatches `history-panel-load-chat`.

## When to use this pattern

- You need a small floating chat with a curated list of prior conversations.
- You want to show how slots can host app-owned UI beside the chat.

## APIs and props demonstrated

| Symbol | Kind | Role in this example |
| --- | --- | --- |
| `<cds-aichat>` | custom element | Mounts the chat UI in a small floating window. |
| `chat-float-layout.css` | stylesheet | Places and sizes the floating window. |
| `openChatByDefault` / `header.hideMinimizeButton` | properties | Keep the window open, with no way to close it. |
| `config.history.isOn` | property | Enables the built-in history panel. |
| `messaging.customSendMessage` | property | Mock backend for outbound messages. |
| `messaging.customLoadHistory` | property | Returns stored `HistoryItem[]` for a named conversation. |
| `onBeforeRender` | property | Captures the `ChatInstance`. |
| `instance.messaging.clearConversation` | method | Resets the current conversation before inserting history. |
| `instance.messaging.insertHistory` | method | Rehydrates the chat with loaded history. |
| `historyPanelElement` | slot | Slot hosting the custom history panel. |
| `history-panel-load-chat` | custom event | Dispatched by the slot element when a user picks a conversation. |

## Chat history configuration

For information on how to set up chat history view the [history-fullscreen/README.md](../history-fullscreen/README.md) guide.

## Run it

**Prerequisite — build the core packages first.** Examples consume the built output of `@carbon/ai-chat-components` and `@carbon/ai-chat`; without this step the dev server will fail with missing-module errors. Rebuild whenever you change anything under `packages/`.

From the repository root:

```bash
npm install
npm run build --workspace=@carbon/ai-chat-components
npm run build --workspace=@carbon/ai-chat

npm run start --workspace=@carbon/ai-chat-examples-web-components-history-float
```

See [../README.md](../README.md) for the full setup walkthrough.
